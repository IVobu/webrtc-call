// V35.0 : retrait d'un fond vert d'un partage, côté spectateur.
// Le flux original n'est jamais modifié : un canvas posé sur la tuile redessine les images avec un canal alpha.
// Les fonctions pures (pixelAlpha, applyToImageData) sont testables sans navigateur.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ChromaKey = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DEFAULTS = { threshold: 42, smoothness: 18, key: "#00b140" };
  const MAX_RENDER_WIDTH = 960;

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  function hexToRgb(value) {
    const match = /^#?([0-9a-f]{6})$/i.exec(String(value || ""));
    if (!match) return [0, 177, 64];
    const number = parseInt(match[1], 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  }

  function normalizeOptions(options) {
    const source = options || {};
    const numberOr = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
    return {
      threshold: clamp(numberOr(source.threshold, DEFAULTS.threshold), 0, 100),
      smoothness: clamp(numberOr(source.smoothness, DEFAULTS.smoothness), 0, 100),
      key: /^#[0-9a-f]{6}$/i.test(String(source.key || "")) ? String(source.key).toLowerCase() : DEFAULTS.key,
    };
  }

  function smoothstep(edge0, edge1, value) {
    if (edge1 <= edge0) return value < edge0 ? 0 : 255;
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return Math.round(t * t * (3 - 2 * t) * 255);
  }

  // Prépare une fois la clé et les seuils : applyToImageData ne recrée plus un objet par pixel.
  function keyMatte(options) {
    const opts = normalizeOptions(options);
    const [kr, kg, kb] = hexToRgb(opts.key);
    return {
      kr, kg, kb,
      tolerance: 0.035 + (opts.threshold / 100) * 0.72,
      feather: 0.01 + (opts.smoothness / 100) * 0.25,
    };
  }

  function pixelAlphaWithMatte(r, g, b, matte) {
    const distance = Math.sqrt((r - matte.kr) ** 2 + (g - matte.kg) ** 2 + (b - matte.kb) ** 2) / 441.6729;
    // Un pixel franchement rouge ou bleu n'est jamais pris pour du vert, même proche de la clé.
    const greenDominance = (g - Math.max(r, b)) / 255;
    if (greenDominance < -0.02 && r + g + b > 30) return 255;
    return smoothstep(matte.tolerance - matte.feather / 2, matte.tolerance + matte.feather / 2, distance);
  }

  // Alpha d'un pixel : 0 = fond vert retiré, 255 = pixel conservé.
  function pixelAlpha(r, g, b, options) {
    return pixelAlphaWithMatte(r, g, b, keyMatte(options));
  }

  // Modifie imageData.data sur place ; renvoie le nombre de pixels retirés.
  function applyToImageData(imageData, options) {
    if (!imageData || !imageData.data) return 0;
    const data = imageData.data;
    const matte = keyMatte(options);
    let removed = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = pixelAlphaWithMatte(data[i], data[i + 1], data[i + 2], matte);
      if (alpha < 255) {
        data[i + 3] = Math.min(data[i + 3], alpha);
        if (alpha === 0) removed += 1;
      }
    }
    return removed;
  }

  function browserDeps() {
    return {
      requestFrame: (callback) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(callback) : setTimeout(callback, 40)),
      cancelFrame: (id) => { if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id); else clearTimeout(id); },
      createCanvas: () => document.createElement("canvas"),
    };
  }

  // Renderer pour une tuile : la vidéo reste la source, le canvas reçoit l'image détourée.
  // getOptions() est relu à chaque image, donc les réglages s'appliquent sans redémarrer.
  function createRenderer(video, canvas, getOptions, deps) {
    const env = deps || browserDeps();
    let running = false;
    let frameId = null;
    let videoFrameId = null;
    let lastWidth = 0;
    let lastHeight = 0;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas 2D indisponible.");

    function draw() {
      if (!running) return;
      if (canvas.isConnected === false) { running = false; return; }
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      const sourceWidth = video.videoWidth;
      const sourceHeight = video.videoHeight;
      const scale = Math.min(1, MAX_RENDER_WIDTH / sourceWidth);
      const width = Math.max(2, Math.round(sourceWidth * scale));
      const height = Math.max(2, Math.round(sourceHeight * scale));
      if (width !== lastWidth || height !== lastHeight) {
        canvas.width = width;
        canvas.height = height;
        lastWidth = width;
        lastHeight = height;
      }
      context.clearRect(0, 0, width, height);
      context.drawImage(video, 0, 0, width, height);
      // Sans données (vidéo protégée / canvas « tainted »), on laisse l'image d'origine visible.
      let imageData = null;
      try { imageData = context.getImageData(0, 0, width, height); } catch (error) { return; }
      applyToImageData(imageData, getOptions ? getOptions() : DEFAULTS);
      context.putImageData(imageData, 0, 0);
    }

    function schedule() {
      if (!running) return;
      // requestVideoFrameCallback ne se déclenche qu'à l'image suivante : tant que la vidéo n'a pas
      // encore de première image, on interroge avec requestAnimationFrame pour ne pas rester noir.
      if (typeof video.requestVideoFrameCallback === "function" && video.readyState >= 2) {
        videoFrameId = video.requestVideoFrameCallback(() => { draw(); schedule(); });
      } else {
        frameId = env.requestFrame(() => { draw(); schedule(); });
      }
    }

    return {
      start() {
        if (running || !video || !canvas) return;
        running = true;
        draw(); // première image même si la vidéo est déjà en pause
        schedule();
      },
      stop() {
        running = false;
        if (frameId !== null) { env.cancelFrame(frameId); frameId = null; }
        if (videoFrameId !== null && typeof video.cancelVideoFrameCallback === "function") {
          try { video.cancelVideoFrameCallback(videoFrameId); } catch (error) { /* déjà annulé */ }
          videoFrameId = null;
        }
      },
      isRunning: () => running,
      draw,
    };
  }

  return { DEFAULTS, MAX_RENDER_WIDTH, hexToRgb, normalizeOptions, pixelAlpha, applyToImageData, createRenderer };
});
