// V34.10 : glisser-déposer d'un avatar vers la source OBS (appli, /obs-import.html, page overlay ouverte dans un navigateur).
// Une carte d'avatar glissée porte ses deux images (repos / parle) ; la dépose les envoie à /api/obs-avatar/<clé>.
// « Bonne taille » : l'image garde sa résolution d'origine ; elle n'est réduite que si elle dépasse la limite du serveur.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ObsAvatarDrop = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const PAYLOAD_TYPE = "application/x-wrtc-avatar";
  const MAX_LENGTH = 3400000; // le serveur refuse au-delà de 3 500 000 caractères
  const DATA_URL = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const FILE_TYPE = /^image\/(png|jpeg|gif|webp)$/;
  const SCALES = [0.85, 0.7, 0.55, 0.4, 0.3, 0.2];

  function isValidDataUrl(value) { return typeof value === "string" && DATA_URL.test(value); }

  // Dépose, dans le transfert d'un glissé, les images d'un preset d'avatar.
  function writePayload(dataTransfer, preset) {
    if (!dataTransfer || !preset) return false;
    const idle = isValidDataUrl(preset.idle) ? preset.idle : "";
    const talking = isValidDataUrl(preset.talking) ? preset.talking : "";
    if (!idle && !talking) return false;
    try {
      dataTransfer.setData(PAYLOAD_TYPE, JSON.stringify({ v: 1, name: String(preset.name || "").slice(0, 60), idle, talking }));
      dataTransfer.effectAllowed = "copyMove";
      return true;
    } catch (error) { return false; }
  }

  function hasPayload(dataTransfer) {
    return !!dataTransfer && Array.from(dataTransfer.types || []).includes(PAYLOAD_TYPE);
  }

  function hasFiles(dataTransfer) {
    return !!dataTransfer && Array.from(dataTransfer.types || []).includes("Files");
  }

  // Lit et valide le contenu glissé ; renvoie { name, idle, talking } (au moins une image valide) ou null.
  function readPayload(dataTransfer) {
    if (!hasPayload(dataTransfer)) return null;
    let raw;
    try { raw = JSON.parse(dataTransfer.getData(PAYLOAD_TYPE)); } catch (error) { return null; }
    if (!raw || typeof raw !== "object") return null;
    const idle = isValidDataUrl(raw.idle) ? raw.idle : "";
    const talking = isValidDataUrl(raw.talking) ? raw.talking : "";
    if (!idle && !talking) return null;
    return { name: typeof raw.name === "string" ? raw.name : "", idle: idle || talking, talking: talking || idle };
  }

  function browserDeps() {
    return {
      loadImage: (src) => new Promise((resolve, reject) => {
        const image = new Image();
        image.onerror = () => reject(new Error("Image illisible."));
        image.onload = () => resolve(image);
        image.src = src;
      }),
      createCanvas: (width, height) => { const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; return canvas; },
    };
  }

  // Garde l'image telle quelle si elle passe ; sinon la réduit par paliers jusqu'à passer sous la limite.
  // Renvoie { data, resized, flattened } : « flattened » = GIF / WebP réduit, donc plus animé.
  async function fit(dataUrl, deps) {
    if (!isValidDataUrl(dataUrl)) throw new Error("Image non acceptée (PNG, JPEG, GIF ou WebP).");
    if (dataUrl.length <= MAX_LENGTH) return { data: dataUrl, resized: false, flattened: false };
    const env = deps || browserDeps();
    const image = await env.loadImage(dataUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("Image illisible.");
    const animatedKind = /^data:image\/(gif|webp)/.test(dataUrl);
    for (const scale of SCALES) {
      const canvas = env.createCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const attempt of [["image/webp", 1], ["image/png"], ["image/webp", 0.92]]) {
        const out = canvas.toDataURL(attempt[0], attempt[1]);
        if (isValidDataUrl(out) && out.length <= MAX_LENGTH) return { data: out, resized: true, flattened: animatedKind };
      }
    }
    throw new Error("Image trop lourde, même réduite.");
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Lecture impossible."));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }

  // Ce qu'une dépose apporte : { idle, talking, resized, flattened, name } prêt à envoyer.
  async function collect(dataTransfer, deps) {
    const payload = readPayload(dataTransfer);
    let idle; let talking; let name = "";
    if (payload) { idle = payload.idle; talking = payload.talking; name = payload.name; }
    else {
      const file = Array.from((dataTransfer && dataTransfer.files) || []).find((f) => FILE_TYPE.test(f.type));
      if (!file) throw new Error("Dépose un avatar de ta bibliothèque ou une image PNG, JPEG, GIF ou WebP.");
      idle = talking = await readFile(file);
      name = file.name || "";
    }
    const a = await fit(idle, deps);
    const b = talking === idle ? a : await fit(talking, deps);
    return { name, idle: a.data, talking: b.data, resized: a.resized || b.resized, flattened: a.flattened || b.flattened };
  }

  async function send(base, key, body, fetchImpl) {
    const run = fetchImpl || (typeof fetch === "function" ? fetch : null);
    if (!run) throw new Error("Envoi impossible ici.");
    const response = await run(`${base || ""}/api/obs-avatar/${key}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!data || !data.success) throw new Error((data && data.error) || "Échec de l'envoi.");
    return data;
  }

  function describe(result) {
    let text = result.name ? `« ${result.name} » envoyé vers OBS.` : "Avatar envoyé vers OBS.";
    if (result.resized) text += result.flattened ? " Image réduite pour passer (l'animation est figée)." : " Image réduite juste ce qu'il faut pour passer.";
    else text += " Taille d'origine conservée.";
    return text;
  }

  // Zone de dépose : getTarget() renvoie { base, key } ; setStatus(texte) affiche le résultat.
  function bindZone(zone, options) {
    const opts = options || {};
    const setStatus = typeof opts.setStatus === "function" ? opts.setStatus : () => {};
    const accepts = (event) => hasPayload(event.dataTransfer) || hasFiles(event.dataTransfer);
    zone.addEventListener("dragover", (event) => { if (!accepts(event)) return; event.preventDefault(); event.dataTransfer.dropEffect = "copy"; zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", async (event) => {
      zone.classList.remove("over");
      if (!accepts(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = typeof opts.getTarget === "function" ? opts.getTarget() : null;
      if (!target || !/^[a-f0-9]{16,32}$/.test(target.key || "")) { setStatus("Clé OBS introuvable : ouvre l'appli dans ce navigateur puis réessaie."); return; }
      setStatus("Envoi vers OBS en cours…");
      try {
        const result = await collect(event.dataTransfer, opts.deps);
        await send(target.base, target.key, { idle: result.idle, talking: result.talking }, opts.fetchImpl);
        setStatus(describe(result));
        if (typeof opts.onSent === "function") opts.onSent(result);
      } catch (error) { setStatus(error && error.message ? error.message : "Import impossible."); }
    });
  }

  return { PAYLOAD_TYPE, MAX_LENGTH, isValidDataUrl, writePayload, hasPayload, hasFiles, readPayload, fit, collect, send, describe, bindZone };
});
