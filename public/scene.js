// V35.32 : scène partagée (étape 1 du mode scène, docs/backlog-v35.md §4).
// Le créateur l'active ; la scène fait deux fois la zone en largeur et en hauteur, et la place, la taille et
// l'ordre des partages sont les mêmes pour toute la salle. Chacun garde sa vue (zoomée ou entière).
(function () {
  "use strict";
  const stage = document.getElementById("share-stage");
  if (!stage || typeof socket === "undefined") return;

  let on = false;
  let pan = { x: 0, y: 0 };
  let shared = {}; // identifiant commun -> { x, y, w, h }
  let before = null; // ma mise en page d'avant la scène
  let chroma = {}; // fond vert retiré pour la salle : identifiant commun -> true / false
  let syncedFor = "";
  let locked = false; // verrou de l'hôte : les invités ne déplacent plus
  let bg = { color: "", image: "" };

  // La même tuile porte une clé différente chez chacun : on la traduit en identifiant commun.
  function idOf(key) {
    let m;
    if (key === "whiteboard") return "wb";
    if (key === "scene-camera-local") return "c:" + localPeerId;
    if ((m = /^scene-camera-(.+)$/.exec(key))) return "c:" + m[1];
    if ((m = /^local-(\d)$/.exec(key))) return "s:" + localPeerId + ":" + m[1];
    if ((m = /^remote-(.+)-(\d)$/.exec(key))) return "s:" + m[1] + ":" + m[2];
    return "";
  }
  const isMine = (key) => /^local-|^scene-camera-local$/.test(key) || (key === "whiteboard" && isRoomCreator());
  const tiles = () => getOrderedShareTiles().reverse(); // du fond vers le dessus
  const pick = (l) => ({ x: l.x, y: l.y, w: l.w, h: l.h });
  const half = (l) => ({ x: l.x / 2, y: l.y / 2, w: l.w / 2, h: l.h / 2 });

  function send(tile) {
    const key = tile.dataset.shareKey;
    const id = idOf(key);
    const layout = shareLayouts.get(key);
    if (!on || !id || !layout || tile.classList.contains("share-maximized")) return;
    // Scène verrouillée : le geste d'un invité est annulé (un partage nouveau, lui, est bien annoncé).
    if (locked && !isRoomCreator() && shared[id]) return place(tile, shared[id]);
    shared[id] = pick(layout);
    socket.emit("scene", { t: "tile", id, layout: shared[id] });
  }
  function place(tile, layout) {
    const next = normalizeShareLayout({ ...layout, manual: true });
    if (tile.classList.contains("share-maximized")) return;
    shareLayouts.set(tile.dataset.shareKey, next);
    applyShareLayout(tile, next);
  }
  // Pendant un déplacement ou un redimensionnement, la position part environ 30 fois par seconde (avant : au relâchement seulement).
  let liveTimer = 0;
  stage.addEventListener("pointerdown", (event) => {
    const tile = event.target.closest?.(".share-tile, .local-share-tile");
    if (!on || event.button !== 0 || !tile) return;
    tile.classList.remove("scene-glide");
    clearInterval(liveTimer);
    let last = "";
    liveTimer = setInterval(() => {
      if (!tile.classList.contains("dragging") && !tile.classList.contains("resizing")) return clearInterval(liveTimer);
      const id = idOf(tile.dataset.shareKey);
      const area = getShareStageMetrics();
      if (!on || !id || !area || (locked && !isRoomCreator())) return;
      const rect = tile.getBoundingClientRect();
      const layout = pick(normalizeShareLayout({ x: (rect.left - area.left) / area.width, y: (rect.top - area.top) / area.height, w: rect.width / area.width, h: rect.height / area.height }));
      const next = JSON.stringify(layout);
      if (next === last) return;
      last = next;
      shared[id] = layout;
      socket.emit("scene", { t: "tile", id, layout });
    }, 33);
  }, true);
  // Position reçue : la tuile glisse jusqu'à elle au lieu de sauter.
  const glides = new WeakMap();
  function glide(tile) {
    tile.classList.add("scene-glide");
    clearTimeout(glides.get(tile));
    glides.set(tile, setTimeout(() => tile.classList.remove("scene-glide"), 200));
  }
  // Emplacement d'un nouveau partage : la case (un quart de la scène en largeur et hauteur) la moins occupée.
  function freeSlot() {
    let best = null;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const cell = { x: col / 4, y: row / 4, w: 0.25, h: 0.25 };
        const score = Object.values(shared).reduce((total, other) => total + shareLayoutOverlap(cell, other), 0);
        if (!best || score < best.score - 1e-9) best = { cell, score };
      }
    }
    return best.cell;
  }

  // --- Vue : un cadre 16:9 (ce qui est diffusé), zoomable, avec de la place autour. ---
  let zoomLevel = 1, frameKey = "";
  const resetPan = () => { pan = { x: 0, y: 0 }; zoomLevel = 1; };
  function applyView() {
    stage.classList.toggle("scene-shared", on);
    const W = stage.clientWidth, H = stage.clientHeight;
    // Cadre de taille constante : le zoom ne change que son échelle (la fenêtre OBS ne bouge pas).
    const w = 1600, h = 900, z = (Math.min(W / w, H / h) || 1) * zoomLevel;
    const vars = { x: Math.round((W - w * z) / 2 + pan.x), y: Math.round((H - h * z) / 2 + pan.y), w, h };
    stage.style.setProperty("--scene-z", z);
    Object.entries(vars).forEach(([k, v]) => stage.style.setProperty("--scene-" + k, v + "px"));
    if (on && frameKey !== w + "x" + h) {
      frameKey = w + "x" + h;
      tiles().forEach((tile) => { const l = shared[idOf(tile.dataset.shareKey)]; if (l) place(tile, l); });
    }
    zoom.hidden = !on;
    zoom.textContent = "⌂ Recentrer";
    obsButton.hidden = !on;
    toggle.textContent = on ? "Arrêter la scène partagée" : "Scène partagée";
    toggle.setAttribute("aria-pressed", String(on));
    const show = document.getElementById("scene-button-enabled");
    if (!show) return;
    toggle.hidden = !on && !show.checked;
    if (!show.onchange) {
      show.checked = localStorage.getItem("webrtc-call-scene-button") === "true";
      toggle.hidden = !on && !show.checked;
      show.onchange = () => { localStorage.setItem("webrtc-call-scene-button", String(show.checked)); applyView(); };
    }
  }

  function applyBackground() {
    videoGrid.style.backgroundColor = on && bg.color ? bg.color : "";
    videoGrid.style.backgroundImage = on && bg.image ? `url("${bg.image}")` : "";
    videoGrid.style.backgroundSize = on && bg.image ? "contain" : "";
    videoGrid.style.backgroundRepeat = on && bg.image ? "no-repeat" : "";
    videoGrid.style.backgroundPosition = on && bg.image ? "center" : "";
  }
  function refreshHostButtons() {
    const host = on && isRoomCreator();
    [colorInput, imageButton, clearButton, lockButton].forEach((node) => { node.hidden = !host; });
    clearButton.hidden = !host || !(bg.color || bg.image);
    lockButton.textContent = locked ? "Déverrouiller" : "Verrouiller";
    lockButton.setAttribute("aria-pressed", String(locked));
    if (bg.color) colorInput.value = bg.color;
  }

  // Fond vert partagé : le réglage est commun, le calcul reste chez chaque spectateur.
  const baseChroma = toggleChromaKey;
  toggleChromaKey = function (tile) {
    baseChroma(tile);
    const id = idOf(tile.dataset.shareKey);
    if (!on || !id.startsWith("s:") || (locked && !isRoomCreator())) return;
    chroma[id] = tile.classList.contains("chroma-on");
    tile.dataset.sceneChroma = id + chroma[id];
    socket.emit("scene", { t: "chroma", id, on: chroma[id] });
  };
  function applyChroma() {
    if (!on) return;
    tiles().forEach((tile) => {
      const id = idOf(tile.dataset.shareKey);
      if (!(id in chroma) || tile.dataset.sceneChroma === id + chroma[id] || !tile.querySelector("video")) return;
      tile.dataset.sceneChroma = id + chroma[id];
      if (tile.classList.contains("chroma-on") !== chroma[id]) baseChroma(tile);
    });
  }

  // payload : { on, tiles, locked, bg, chroma }
  function receive(state) {
    locked = Boolean(state.on && state.locked);
    bg = state.bg || { color: "", image: "" };
    chroma = { ...state.chroma };
    applyKey(state.key);
    if (state.on && !on) {
      on = true;
      resetPan();
      frameKey = "";
      before = new Map(shareLayouts);
      shared = { ...state.tiles };
      applyView();
      const later = [];
      tiles().forEach((tile) => {
        const layout = shared[idOf(tile.dataset.shareKey)];
        if (layout) place(tile, layout);
        else later.push(tile);
      });
      Object.keys(shared).forEach((id) => { // ordre d'empilement envoyé par le serveur
        const tile = tiles().find((t) => idOf(t.dataset.shareKey) === id);
        if (tile) bringShareTileToFront(tile);
      });
      later.forEach((tile) => {
        const current = shareLayouts.get(tile.dataset.shareKey);
        if (!current) return;
        place(tile, current);
        if (isMine(tile.dataset.shareKey)) send(tile);
      });
    } else if (!state.on && on) {
      on = false;
      shared = {};
      applyView();
      // V36.22 : chacun retrouve sa mise en page d'avant (sans la marquer « manuelle »).
      tiles().forEach((tile) => {
        const key = tile.dataset.shareKey;
        tile.classList.remove("scene-glide");
        let old = before && before.get(key);
        if (!old) { shareLayouts.delete(key); old = findFreeShareLayout(tile); } // arrivé pendant la scène
        shareLayouts.set(key, applyShareLayout(tile, old));
      });
      before = null;
    }
    applyView();
    applyBackground();
    applyChroma();
    refreshHostButtons();
    updateShareStageState();
  }

  socket.on("scene", (message) => {
    if (!message) return;
    if (message.t === "state") return receive(message);
    if (message.t === "bg") { bg = message.bg || { color: "", image: "" }; applyBackground(); return refreshHostButtons(); }
    if (message.t === "lock") { locked = Boolean(message.locked); return refreshHostButtons(); }
    if (message.t === "key") return applyKey(message);
    if (message.t === "chroma") { chroma[message.id] = message.on; return applyChroma(); }
    if (message.t !== "tile" || !on) return;
    shared[message.id] = message.layout;
    const tile = tiles().find((t) => idOf(t.dataset.shareKey) === message.id);
    if (!tile || tile.classList.contains("dragging") || tile.classList.contains("resizing")) return;
    glide(tile);
    place(tile, message.layout);
    bringShareTileToFront(tile);
    updateShareStageState();
  });

  // --- Raccords avec la mise en page existante (client.js) ---
  const baseMetrics = getShareStageMetrics;
  getShareStageMetrics = function () {
    if (!on) return baseMetrics();
    const rect = videoGrid.getBoundingClientRect();
    return rect.width && rect.height ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
  };
  const baseSave = saveShareTileLayout;
  saveShareTileLayout = function (tile) { baseSave(tile); send(tile); };
  const baseOptimize = optimizeShareLayouts;
  optimizeShareLayouts = function () {
    const done = baseOptimize();
    if (done) tiles().forEach(send);
    return done;
  };
  const baseRegister = registerShareTile;
  registerShareTile = function (tile, key) {
    baseRegister(tile, key);
    if (!on || !tile) return;
    const known = shared[idOf(key)];
    if (known) return place(tile, known);
    place(tile, freeSlot());
    if (isMine(key)) send(tile);
  };

  // --- Boutons et déplacement de la vue ---
  const bar = document.createElement("div");
  bar.className = "scene-bar";
  const make = (handler) => {
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", handler);
    bar.append(button);
    return button;
  };
  const toggle = make(() => {
    if (on) return socket.emit("scene", { t: "off" });
    // Ce que je vois maintenant remplit le cadre.
    const start = {};
    tiles().forEach((tile) => {
      const id = idOf(tile.dataset.shareKey);
      const layout = shareLayouts.get(tile.dataset.shareKey);
      if (id && layout) start[id] = pick(layout);
    });
    socket.emit("scene", { t: "on", tiles: start });
  });
  toggle.hidden = localStorage.getItem("webrtc-call-scene-button") !== "true";
  const zoom = make(() => { resetPan(); applyView(); });
  // Fenêtre à capturer dans OBS : uniquement l'intérieur du cadre.
  const obsButton = make(() => window.openSceneOutput?.());
  obsButton.textContent = "Fenêtre OBS";
  // V35.34 : fond de scène (couleur ou image) et verrou, réservés à l'hôte.
  const sendBackground = (next) => socket.emit("scene", { t: "bg", color: next.color || "", image: next.image || "" });
  const colorInput = document.createElement("input");
  colorInput.type = "color"; colorInput.value = "#101b30"; colorInput.title = "Couleur du fond de scène";
  colorInput.setAttribute("aria-label", colorInput.title);
  colorInput.addEventListener("change", () => sendBackground({ color: colorInput.value }));
  bar.append(colorInput);
  const fileInput = document.createElement("input");
  fileInput.type = "file"; fileInput.accept = "image/png,image/jpeg,image/webp"; fileInput.hidden = true;
  const imageButton = make(() => fileInput.click());
  imageButton.textContent = "Image de fond";
  bar.append(fileInput);
  // L'image est réduite (1920 px au plus, JPEG) avant l'envoi à la salle.
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = () => {
      const scale = Math.min(1, 1920 / Math.max(picture.naturalWidth, picture.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const data = canvas.toDataURL("image/jpeg", 0.8);
      if (data.length > 2000000) return setMediaStatus("Image de fond trop lourde.");
      sendBackground({ image: data });
    };
    picture.onerror = () => { URL.revokeObjectURL(url); setMediaStatus("Image de fond illisible."); };
    picture.src = url;
  });
  const clearButton = make(() => sendBackground({}));
  clearButton.textContent = "Retirer le fond";
  const lockButton = make(() => socket.emit("scene", { t: "lock", locked: !locked }));
  bar.addEventListener("pointerdown", (event) => event.stopPropagation());
  stage.append(bar);

  const background = (target) => on && (target === stage || target === videoGrid || target === localShares);
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !background(event.target)) return;
    const start = { x: event.clientX - pan.x, y: event.clientY - pan.y };
    const move = (e) => { pan = { x: e.clientX - start.x, y: e.clientY - start.y }; applyView(); };
    const doc = stage.ownerDocument || document; // fenêtre détachée / PiP
    const end = () => { doc.removeEventListener("pointermove", move); doc.removeEventListener("pointerup", end); };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", end);
  });
  const area = stage.parentElement || stage; // aussi autour de la zone des partages
  area.addEventListener("pointerdown", (event) => {
    if (!on || event.button !== 1) return;
    event.preventDefault(); event.stopPropagation();
    const start = { x: event.clientX - pan.x, y: event.clientY - pan.y };
    const doc = stage.ownerDocument || document;
    const move = (e) => { pan = { x: e.clientX - start.x, y: e.clientY - start.y }; applyView(); };
    const end = () => { doc.removeEventListener("pointermove", move); doc.removeEventListener("pointerup", end); };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", end);
  }, true);
  area.addEventListener("wheel", (event) => {
    if (!on || event.target.closest(".scene-bar, .wb-tile, .sbx-obj, input, select, textarea")) return;
    event.preventDefault();
    const next = Math.max(0.3, Math.min(4, zoomLevel * (event.deltaY > 0 ? 1 / 1.1 : 1.1))), k = next / zoomLevel;
    const r = stage.getBoundingClientRect(), dx = event.clientX - r.left - r.width / 2, dy = event.clientY - r.top - r.height / 2;
    pan = { x: dx - (dx - pan.x) * k, y: dy - (dy - pan.y) * k };
    zoomLevel = next;
    applyView();
  }, { passive: false });
  window.addEventListener("resize", applyView);
  if (typeof ResizeObserver === "function") new ResizeObserver(() => applyView()).observe(stage); // fenêtre détachée

  // Entrée en salle, reconnexion, sortie.
  setInterval(() => {
    const key = joinedRoomCode && socket.connected ? joinedRoomCode + "|" + socket.id : "";
    toggle.hidden = !key || !isRoomCreator() || (!on && localStorage.getItem("webrtc-call-scene-button") !== "true");
    refreshHostButtons();
    applyChroma();
    if (key === syncedFor) return;
    syncedFor = key;
    if (on) receive({ on: false });
    if (key) socket.emit("scene", { t: "sync" });
  }, 700);
  applyView();
  refreshHostButtons();
  // Seuil et lissage du fond vert communs à la salle pendant la scène.
  ["chroma-threshold", "chroma-smoothness"].forEach((name) => document.getElementById(name)?.addEventListener("change", () => {
    if (on && (!locked || isRoomCreator())) socket.emit("scene", { t: "key", threshold: sceneSettings.threshold, smoothness: sceneSettings.smoothness });
  }));
  function applyKey(key) {
    if (!key) return;
    sceneSettings.threshold = key.threshold;
    sceneSettings.smoothness = key.smoothness;
    applySceneSettings();
  }
  window.sceneApi = { background: () => bg, isOn: () => on, isLocked: () => locked, idOf, tileById: (id) => tiles().find((t) => idOf(t.dataset.shareKey) === id) };
})();
