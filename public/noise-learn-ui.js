// V36.27 : réglages « Mes bruits à ignorer » (Réglages > Filtres du microphone).
(function () {
  "use strict";
  const KEY = "webrtc-call-noise-learn-v1"; // copié dans le fichier de profil comme les autres réglages
  const load = () => {
    const base = { enabled: false, sensitivity: 50, sounds: [] };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (error) { console.error(error); return base; }
  };
  const state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (error) { console.error(error); return false; } };
  const templates = () => state.sounds.filter((s) => s.on !== false).flatMap((s) => s.frames);
  const active = () => state.enabled && templates().length > 0;
  const Node_ = window.AudioWorkletNode;
  const mono = { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: "explicit" };
  // Utilisé par mic-filters.js : ajoute le filtre en tête de chaîne.
  window.noiseLearnFilter = {
    active: () => { Object.assign(state, load()); return active(); },
    async insert(ctx, head) {
      if (!active() || !Node_) return head;
      await ctx.audioWorklet.addModule("noise-learn.js");
      const node = new Node_(ctx, "noise-learn", Object.assign({ processorOptions: { templates: templates(), sensitivity: state.sensitivity } }, mono));
      head.connect(node);
      return node;
    }
  };

  const anchor = document.getElementById("noise-gate-enabled");
  const panel = anchor && anchor.closest('[data-settings-section="mic-filters"]');
  if (!panel) return;
  const box = document.createElement("div");
  box.className = "noise-learn";
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const check = (text, checked, onChange) => {
    const label = make("label", { className: "setting-option" });
    const input = make("input", { type: "checkbox", checked });
    input.addEventListener("change", () => onChange(input.checked));
    label.append(input, " " + text);
    return label;
  };
  const rebuild = () => { if (typeof switchAudioDevice === "function") switchAudioDevice({ persist: false }); };
  const changed = () => { save(); render(); rebuild(); };
  const status = make("p", { className: "noise-learn-status" });
  status.setAttribute("role", "status");
  const list = make("div", {});
  const enabled = check("Ignorer mes bruits enregistrés", state.enabled, (v) => { state.enabled = v; changed(); });
  const record = make("button", { type: "button", textContent: "Enregistrer un bruit (4 s)" });
  const sensitivity = make("label", { className: "setting-option" });
  const slider = make("input", { type: "range", min: "0", max: "100", step: "5", value: String(state.sensitivity) });
  slider.addEventListener("change", () => { state.sensitivity = Number(slider.value); changed(); });
  sensitivity.append("Sensibilité ", slider);

  function render() {
    list.replaceChildren(...state.sounds.map((sound) => {
      const row = make("div", { className: "noise-learn-row" });
      const remove = make("button", { type: "button", textContent: "Supprimer" });
      remove.addEventListener("click", () => { state.sounds = state.sounds.filter((s) => s !== sound); changed(); });
      row.append(check(sound.name, sound.on !== false, (v) => { sound.on = v; changed(); }), remove);
      return row;
    }));
  }

  record.addEventListener("click", async () => {
    let stream, ctx;
    record.disabled = true;
    try {
      const device = document.getElementById("audio-device-select")?.value;
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: true };
      if (device && !device.startsWith("__")) audio.deviceId = { exact: device };
      // Capture sans les filtres de l'appli, pour enregistrer le bruit brut.
      stream = await (window.rawGetUserMedia || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices))({ audio });
      ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
      await ctx.resume();
      await ctx.audioWorklet.addModule("noise-learn.js");
      const node = new Node_(ctx, "noise-learn", Object.assign({ processorOptions: { learn: true } }, mono));
      const frames = [];
      node.port.onmessage = (event) => frames.push(event.data);
      ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination); // sortie silencieuse
      status.textContent = "Fais le bruit maintenant, sans parler…";
      await new Promise((done) => setTimeout(done, 4000));
      const kept = window.NoiseLearn.summarize(frames);
      if (kept.length < 3) { status.textContent = "Rien d'assez fort entendu : rapproche-toi du micro et réessaie."; return; }
      const sound = { name: "Bruit " + (state.sounds.length + 1), on: true, frames: kept };
      state.sounds.push(sound);
      state.enabled = true;
      enabled.querySelector("input").checked = true;
      if (!save()) { state.sounds.pop(); status.textContent = "Stockage du navigateur plein : bruit non gardé."; return; }
      status.textContent = sound.name + " enregistré.";
      render();
      rebuild();
    } catch (error) {
      console.error(error);
      status.textContent = "Enregistrement impossible : " + error.message;
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      record.disabled = false;
    }
  });

  box.append(make("strong", { textContent: "Mes bruits à ignorer" }), enabled, record, status, list, sensitivity,
    make("p", { textContent: "Seul le bruit est atténué, ta voix est gardée au mieux. Réenregistre tes anciens bruits pour un meilleur résultat. Si la voix sonne étouffée, baisse la sensibilité." }));
  panel.append(box);
  render();
})();
