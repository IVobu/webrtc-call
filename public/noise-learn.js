// V36.27 : bruits de fond personnalisés (miaulements, sonnette…). On enregistre le bruit, puis il est
// atténué quand le son entendu lui ressemble (V36.28 : sans couper la voix). Même fichier pour la page, le fil audio et les tests.
(function (root) {
  "use strict";
  const SIZE = 1024, HOP = 256, BANDS = 24, FLOOR = 0.004;
  const RATE = typeof root.sampleRate === "number" ? root.sampleRate : 48000;
  const hann = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const mel = (f) => 2595 * Math.log10(1 + f / 700);
  const hz = (m) => 700 * (10 ** (m / 2595) - 1);
  const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round((hz(mel(80) + ((mel(8000) - mel(80)) * i) / BANDS) * SIZE) / RATE));

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j |= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        for (let k = 0, cr = 1, ci = 0; k < len / 2; k++) {
          const u = i + k, v = u + len / 2;
          const xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr;
          re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
          const next = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = next;
        }
      }
    }
  }

  // Forme du spectre (log-énergie par bande, indépendante du volume) ; null si trop faible.
  function features(frame) {
    let power = 0;
    for (let i = 0; i < SIZE; i++) power += frame[i] * frame[i];
    if (Math.sqrt(power / SIZE) < FLOOR) return null;
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = frame[i] * hann[i];
    fft(re, im);
    return shape(re, im);
  }

  function shape(re, im) {
    const out = new Array(BANDS);
    let mean = 0;
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      const end = Math.max(edges[b] + 1, edges[b + 1]);
      for (let k = edges[b]; k < end; k++) sum += re[k] * re[k] + im[k] * im[k];
      out[b] = Math.log(sum / (end - edges[b]) + 1e-6);
      mean += out[b] / BANDS;
    }
    return out.map((v) => v - mean);
  }

  const norm = (v) => Math.sqrt(v.reduce((sum, x) => sum + x * x, 0)) || 1;

  function similarity(a, templates) {
    let best = -1;
    const na = norm(a);
    for (const t of templates) {
      let dot = 0;
      for (let i = 0; i < BANDS; i++) dot += a[i] * t[i];
      dot /= na * norm(t);
      if (dot > best) best = dot;
    }
    return best;
  }

  // Limite l'écart entre bandes fortes et faibles (les bandes vides ne faussent plus la comparaison).
  const clip = (v) => {
    const low = Math.max(...v) - 8, out = v.map((x) => Math.max(x, low));
    const mean = out.reduce((sum, x) => sum + x, 0) / out.length;
    return out.map((x) => x - mean);
  };

  // Garde au plus `max` formes différentes d'un enregistrement.
  function summarize(frames, max = 60) {
    const kept = [];
    for (const f of frames) if (f && (!kept.length || similarity(f, kept) < 0.985)) kept.push(f);
    const step = Math.max(1, kept.length / max);
    const out = [];
    for (let i = 0; i < kept.length && out.length < max; i += step) out.push(kept[Math.floor(i)].map((v) => Math.round(v * 1000) / 1000));
    return out;
  }

  // Curseur 0..100 → seuil de ressemblance (plus de sensibilité = seuil plus bas).
  const threshold = (sensitivity) => 0.97 - (Math.min(100, Math.max(0, sensitivity)) / 100) * 0.17;

  // V36.28 : la voix n'est plus coupée. Chaque tranche de son est décomposée en fréquences, et seule la
  // part expliquée par le bruit appris est retirée ; ce qui dépasse nettement du bruit (la voix) est gardé.
  const OVER = 2.5, MIN_GAIN = 0.08;

  function createGate(templates, sensitivity) {
    // Les bruits enregistrés en V36.27 sont normalisés (norme 1) : on leur redonne un relief approché.
    const profiles = templates.map((t) => {
      const k = Math.abs(norm(t) - 1) < 0.01 ? 7 : 1;
      const p = t.map((v) => Math.exp(v * k));
      const strong = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, BANDS / 2);
      return { t, p, strong };
    });
    const window = Float64Array.from(hann, (v) => Math.sqrt(v));
    const frame = new Float32Array(SIZE), overlap = new Float32Array(SIZE), ready = new Float32Array(HOP);
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    const half = SIZE / 2;
    const gains = new Float64Array(half + 1).fill(1), wanted = new Float64Array(half + 1);
    const noise = new Float64Array(half + 1), bandOf = new Int16Array(half + 1);
    for (let k = 0, b = 0; k <= half; k++) {
      while (b < BANDS - 1 && k >= edges[b + 1]) b++;
      bandOf[k] = b;
    }
    let filled = 0, hits = 0, hold = 0, current = null, level = 0, power0 = 0;
    const memory = new Float64Array(half + 1); // spectre précis du bruit
    // Les 16 dernières tranches : ce qui vient de s'ajouter par rapport à elles révèle un bruit sous la voix.
    const past = Array.from({ length: 16 }, () => new Float64Array(half + 1));
    const added = new Float64Array(half + 1), addedRe = new Float64Array(half + 1), addedIm = new Float64Array(half + 1);
    let at = 0, seen = 0, onset = 0
    const limit = threshold(sensitivity);

    // Volume actuel du bruit : les bandes où la voix s'ajoute sont ignorées (on prend le bas du classement).
    function estimate(profile, xr = re, xi = im) {
      const ratios = profile.strong.map((b) => {
        let sum = 0;
        const end = Math.max(edges[b] + 1, edges[b + 1]);
        for (let k = edges[b]; k < end; k++) sum += xr[k] * xr[k] + xi[k] * xi[k];
        return sum / (end - edges[b]) / profile.p[b];
      }).sort((x, y) => x - y);
      return ratios[Math.floor(ratios.length * 0.35)];
    }

    function step() {
      for (let i = 0; i < SIZE; i++) { re[i] = frame[i] * window[i]; im[i] = 0; }
      fft(re, im);
      let power = 0;
      for (let i = 0; i < SIZE; i++) power += frame[i] * frame[i];
      let found = null, best = limit;
      if (Math.sqrt(power / SIZE) >= FLOOR) {
        const f = shape(re, im);
        for (const profile of profiles) {
          const score = similarity(f, [profile.t]);
          if (score >= best) { best = score; found = profile; }
        }
      }
      hits = found ? hits + 1 : 0;
      const long = Math.round((RATE * 0.35) / HOP);
      const before = past[at];
      for (let k = 0; k <= half; k++) {
        const p = re[k] * re[k] + im[k] * im[k];
        added[k] = Math.max(0, p - 1.5 * before[k]);
        addedRe[k] = Math.sqrt(added[k]);
        before[k] = p;
      }
      at = (at + 1) % past.length;
      let fresher = null;
      if (++seen > past.length && !found && hold === 0) {
        const f = clip(shape(addedRe, addedIm));
        let top = limit;
        for (const profile of profiles) {
          const score = similarity(f, [clip(profile.t)]);
          if (score >= top) { top = score; fresher = profile; }
        }
      }
      onset = fresher ? onset + 1 : 0;
      if (onset >= 3) {
        current = fresher; hold = long; power0 = 0;
        level = estimate(fresher, addedRe, addedIm);
        memory.set(added);
      }
      // Bruit reconnu seul : on mémorise son spectre (sauf saut de volume, signe que la voix arrive).
      if (hits >= 2 && (hold === 0 || found !== current || power < power0 * 1.5)) {
        const fresh = hold === 0 || found !== current;
        current = found; hold = long;
        const now = estimate(found);
        level = fresh ? now : level + (now - level) * 0.2;
        power0 = fresh ? power : power0 + (power - power0) * 0.2;
        for (let k = 0; k <= half; k++) {
          const p = re[k] * re[k] + im[k] * im[k];
          memory[k] = fresh ? p : memory[k] + (p - memory[k]) * 0.3;
        }
      }
      const on = hold > 0 && current;
      const scale = on ? estimate(current) : 0;
      // Tant que les fréquences du bruit restent présentes (même sous la voix), le filtre reste actif.
      if (on && scale > level * 0.3) hold = long;
      else if (hold > 0) hold--;
      const follow = on ? Math.min(1.2, scale / (level || 1)) : 0;
      for (let k = 0; k <= half; k++) {
        const p = re[k] * re[k] + im[k] * im[k] + 1e-12;
        noise[k] = on ? Math.max(follow * memory[k], 0.3 * scale * current.p[bandOf[k]]) : 0;
        wanted[k] = Math.max(MIN_GAIN, 1 - (OVER * noise[k]) / p);
      }
      for (let k = 0; k <= half; k++) {
        // Lissage entre fréquences voisines et dans le temps : évite les « gazouillis » du filtrage.
        const g = 0.25 * wanted[Math.max(0, k - 1)] + 0.5 * wanted[k] + 0.25 * wanted[Math.min(half, k + 1)];
        gains[k] += (g - gains[k]) * (g > gains[k] ? 0.8 : 0.5);
        re[k] *= gains[k]; im[k] *= gains[k];
        if (k > 0 && k < half) { re[SIZE - k] = re[k]; im[SIZE - k] = -im[k]; }
      }
      for (let i = 0; i < SIZE; i++) im[i] = -im[i]; // FFT inverse par conjugaison
      fft(re, im);
      for (let i = 0; i < SIZE; i++) overlap[i] += ((re[i] / SIZE) * window[i]) / 2;
      ready.set(overlap.subarray(0, HOP));
      overlap.copyWithin(0, HOP);
      overlap.fill(0, SIZE - HOP);
    }

    return function process(input, output) {
      for (let i = 0; i < output.length; i++) {
        output[i] = ready[filled];
        frame[SIZE - HOP + filled] = input ? input[i] : 0;
        if (++filled === HOP) {
          filled = 0;
          step();
          frame.copyWithin(0, HOP);
        }
      }
    };
  }

  const api = { SIZE, HOP, features, similarity, summarize, threshold, createGate };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NoiseLearn = api;

  if (typeof root.registerProcessor === "function") {
    root.registerProcessor("noise-learn", class extends root.AudioWorkletProcessor {
      constructor(options) {
        super();
        const o = options.processorOptions || {};
        this.learn = Boolean(o.learn);
        this.gate = this.learn ? null : createGate(o.templates || [], o.sensitivity);
        this.window = new Float32Array(SIZE);
        this.filled = 0;
      }
      process(inputs, outputs) {
        const input = inputs[0][0], output = outputs[0][0];
        if (!this.learn) { this.gate(input, output); return true; }
        if (!input) return true;
        for (let i = 0; i < input.length; i++) {
          this.window.copyWithin(0, 1);
          this.window[SIZE - 1] = input[i];
          if (++this.filled === HOP) { this.filled = 0; const f = features(this.window); if (f) this.port.postMessage(f); }
        }
        return true;
      }
    });
  }
})(globalThis);
