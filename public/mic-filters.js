// V35.19 : expandeur (bruits faibles) et compresseur sur le micro, activables dans les réglages.
(function () {
  "use strict";
  const KEY = "webrtc-call-mic-filters-v1";
  const prefs = { expander: false, compressor: false, volume: 100 };
  const read = () => { try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (error) { console.error(error); } };
  read();
  const media = navigator.mediaDevices;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!media || !Ctx) return;
  const getUserMedia = media.getUserMedia.bind(media);
  window.rawGetUserMedia = getUserMedia; // V36.27 : capture brute pour apprendre un bruit
  // V35.42 : volume d'envoi (0 à 200 %) et porte de bruit en fondu passent par la même chaîne audio.
  const volumes = new Set();
  const gateOn = () => Boolean(document.getElementById("noise-gate-enabled")?.checked);
  const needed = () => prefs.rnnoise || prefs.clarity || prefs.compressor || prefs.expander || prefs.volume !== 100 || gateOn() || Boolean(window.noiseLearnFilter?.active());
  async function filtered(raw) {
    const ctx = new Ctx({ sampleRate: 48000 });
    await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, 500))]);
    if (ctx.state !== "running") { ctx.close(); return raw; } // jamais de micro muet : on garde la piste brute
    const source = ctx.createMediaStreamSource(new MediaStream([raw]));
    const analyser = ctx.createAnalyser();
    const gain = ctx.createGain();
    const out = ctx.createMediaStreamDestination();
    out.channelCount = 1; // V36.23 : sortie mono (deux canaux par défaut)
    out.channelCountMode = "explicit";
    source.connect(analyser);
    let head = source;
    try { head = await window.noiseLearnFilter?.insert(ctx, source) || source; } // V36.27 : en premier, sur le son brut
    catch (error) { console.error("Bruits personnalisés indisponibles :", error); }
    if (prefs.rnnoise) {
      try {
        const lib = await import("./vendor/rnnoise/index.js");
        const wasmBinary = await lib.loadRnnoise({ url: "vendor/rnnoise/rnnoise.wasm", simdUrl: "vendor/rnnoise/rnnoise_simd.wasm" });
        await ctx.audioWorklet.addModule("vendor/rnnoise/workletProcessor.js");
        head = head.connect(new lib.RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary }));
      } catch (error) { console.error("RNNoise indisponible :", error); }
    }
    if (prefs.clarity) {
      const low = ctx.createBiquadFilter(); low.type = "highpass"; low.frequency.value = 90;
      const presence = ctx.createBiquadFilter(); presence.type = "peaking"; presence.frequency.value = 3000; presence.gain.value = 4;
      head = head.connect(low).connect(presence);
    }
    let node = head.connect(gain);
    if (prefs.compressor) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
      node = node.connect(comp);
    }
    // La détection de la porte écoute AVANT la porte (sinon, fermée, elle ne se rouvrirait jamais).
    const tap = ctx.createMediaStreamDestination();
    node.connect(tap);
    const gate = ctx.createGain();
    const volume = ctx.createGain();
    volume.gain.value = prefs.volume / 100;
    const limiter = ctx.createDynamicsCompressor(); // évite la saturation au-dessus de 100 %
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.1;
    node.connect(gate).connect(volume).connect(limiter).connect(out);
    volumes.add(volume);
    const data = new Float32Array(analyser.fftSize);
    let lastVoice = 0;
    const timer = prefs.expander ? setInterval(() => {
      analyser.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
      if (rms > 0.012) lastVoice = Date.now();
      const open = Date.now() - lastVoice < 300;
      gain.gain.setTargetAtTime(open ? 1 : 0.15, ctx.currentTime, open ? 0.01 : 0.15);
    }, 20) : 0;
    const track = out.stream.getAudioTracks()[0];
    const stop = track.stop.bind(track);
    track.wrtcTap = tap.stream.getAudioTracks()[0];
    // Ouverture rapide (début des mots gardé), fermeture en fondu d'environ une demi-seconde.
    track.wrtcGate = (closed) => gate.gain.setTargetAtTime(closed ? 0 : 1, ctx.currentTime, closed ? 0.15 : 0.012);
    track.stop = () => { volumes.delete(volume); clearInterval(timer); raw.stop(); stop(); ctx.close().catch(() => {}); };
    track.getSettings = () => raw.getSettings();
    track.applyConstraints = (c) => raw.applyConstraints(c);
    Object.defineProperty(track, "label", { get: () => raw.label });
    raw.addEventListener("ended", () => { clearInterval(timer); stop(); track.dispatchEvent(new Event("ended")); });
    return track;
  }
  media.getUserMedia = async (constraints) => {
    const stream = await getUserMedia(constraints);
    read();
    const raw = stream.getAudioTracks()[0];
    if (!raw || !needed()) return stream;
    try { return new MediaStream([await filtered(raw), ...stream.getVideoTracks()]); }
    catch (error) { console.error("Filtres micro indisponibles :", error); return stream; }
  };
  const anchor = document.getElementById("noise-gate-enabled");
  const host = anchor && (anchor.closest("label") || anchor);
  if (!host) return;
  const save = () => localStorage.setItem(KEY, JSON.stringify(prefs));
  const rebuild = () => { if (typeof switchAudioDevice === "function") switchAudioDevice({ persist: false }); };
  const volumeLabel = document.createElement("label");
  volumeLabel.className = "setting-option mic-volume";
  const slider = document.createElement("input");
  slider.type = "range"; slider.id = "mic-volume"; slider.min = "0"; slider.max = "200"; slider.step = "5"; slider.value = String(prefs.volume);
  const shown = document.createElement("output");
  shown.textContent = prefs.volume + " %";
  slider.addEventListener("input", () => {
    prefs.volume = Number(slider.value);
    shown.textContent = prefs.volume + " %";
    volumes.forEach((v) => { v.gain.value = prefs.volume / 100; });
    save();
  });
  slider.addEventListener("change", () => { if (!volumes.size) rebuild(); });
  volumeLabel.append("Volume de mon micro (envoi) ", slider, shown);
  host.before(volumeLabel);
  anchor.addEventListener("change", () => { if (anchor.checked && !volumes.size) rebuild(); });
  [["rnnoise", "Anti-bruit RNNoise (clavier, souffle)"], ["clarity", "Voix plus nette"], ["compressor", "Compresseur (égalise la voix)"], ["expander", "Expandeur (atténue claviers et bruits faibles)"]].reverse().forEach(([name, text]) => {
    const label = document.createElement("label");
    label.className = "setting-option";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = Boolean(prefs[name]);
    box.addEventListener("change", () => {
      prefs[name] = box.checked;
      localStorage.setItem(KEY, JSON.stringify(prefs));
      if (typeof switchAudioDevice === "function") switchAudioDevice({ persist: false });
    });
    label.append(box, " " + text);
    host.after(label);
  });
})();
