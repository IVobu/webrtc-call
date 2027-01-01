// V35.35 : bac à sable de la scène partagée. Tout objet (trait ou image) = { id, k, p, x, y, w, h, d, c } :
// p = parent ("" fond, partage, ou autre objet) ; x,y,w,h en fractions du parent, donc un objet lié suit son parent.
(function () {
  "use strict";
  const stage = document.getElementById("share-stage");
  if (!stage || typeof socket === "undefined" || !window.sceneApi) return;
  const scene = window.sceneApi;
  const objects = new Map(), nodes = new Map(), selected = new Set();
  let tool = "hand", gesture = null;
  const mk = (tag, cls, parent) => { const n = document.createElement(tag); n.className = cls; if (parent) parent.append(n); return n; };
  const editable = () => scene.isOn() && (!scene.isLocked() || isRoomCreator());
  const uid = () => "o-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const history = [];
  const remember = (undo) => { history.push(undo); if (history.length > 60) history.shift(); };
  const subtree = (id) => [objects.get(id), ...[...objects.values()].filter((o) => o.p === id).flatMap((o) => subtree(o.id))].filter(Boolean);
  function erase(ids) {
    if (ids.some(isHeld)) setMediaStatus("Objet verrouillé : déverrouille-le d’abord.");
    ids = ids.filter((id) => !isHeld(id));
    const gone = ids.flatMap(subtree);
    if (!gone.length) return;
    ids.forEach((id) => { if (objects.has(id)) remove(id); });
    remember(() => gone.forEach(put));
  }
  const create = (o) => { put(o); remember(() => remove(o.id)); };
  const put = (o) => { if (o.l && objects.get(o.id)?.l) return; objects.set(o.id, o); socket.emit("sbx", { t: "put", o }); render(); };
  function drop(id) { [...objects.values()].filter((o) => o.p === id).forEach((o) => drop(o.id)); objects.delete(id); selected.delete(id); }
  const isHeld = (id) => subtree(id).some((o) => o.l);
  const remove = (id) => { if (isHeld(id)) return setMediaStatus("Objet verrouillé : déverrouille-le d’abord."); drop(id); socket.emit("sbx", { t: "del", id }); render(); };

  // Couche calée sur l'image réellement affichée d'un partage : les dessins restent au même endroit chez chacun.
  function layerOf(tile) {
    const layer = tile.querySelector(":scope > .sbx-layer") || mk("div", "sbx-layer", tile);
    const v = tile.querySelector("video"), W = tile.clientWidth, H = tile.clientHeight;
    let w = W, h = H;
    if (v && v.videoWidth) { const k = Math.min(W / v.videoWidth, H / v.videoHeight); w = v.videoWidth * k; h = v.videoHeight * k; }
    Object.assign(layer.style, { left: (W - w) / 2 + "px", top: (H - h) / 2 + "px", width: w + "px", height: h + "px" });
    return layer;
  }
  const measure = document.createElement("canvas").getContext("2d");
  const textWidth = (t) => { measure.font = "bold 80px sans-serif"; return Math.ceil(measure.measureText(t).width) + 20; };
  // Source web (comme une source navigateur d'OBS). Seulement https et jamais notre propre site ;
  // chez les autres, rien ne se charge sans un clic (le site visité voit leur adresse IP).
  const trusted = new Set();
  function webUrl(text) {
    try {
      const u = new URL(text);
      return u.protocol === "https:" && ![location.hostname, "localhost", "127.0.0.1", "[::1]"].includes(u.hostname) ? u : null;
    } catch { return null; }
  }
  function buildWeb(o, n) {
    const u = webUrl(o.d);
    if (!u) return;
    const load = mk("button", "sbx-web-load", n);
    load.type = "button"; load.textContent = "Charger " + u.hostname; load.title = u.href;
    load.onclick = () => {
      trusted.add(o.d); load.remove();
      const frame = mk("iframe", "", n);
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.allow = "autoplay"; frame.src = u.href;
      const use = mk("button", "sbx-web-use", n);
      use.type = "button"; use.textContent = "Interagir";
      use.onclick = () => { use.textContent = n.classList.toggle("active") ? "Terminer" : "Interagir"; };
    };
    if (trusted.has(o.d)) load.onclick();
  }
  function build(o) {
    const n = mk("div", "sbx-obj sbx-" + o.k);
    n.dataset.id = o.id;
    if (o.k === "img") { const img = mk("img", "", n); img.src = o.d; img.draggable = false; }
    else if (o.k === "web") buildWeb(o, n);
    else if (o.k === "text") {
      const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), text = document.createElementNS(ns, "text");
      svg.setAttribute("viewBox", `0 0 ${textWidth(o.d)} 100`);
      text.setAttribute("x", "50%"); text.setAttribute("y", "78"); text.setAttribute("fill", o.c); text.textContent = o.d;
      svg.append(text); n.append(svg);
    }
    else {
      const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), line = document.createElementNS(ns, "polyline");
      svg.setAttribute("viewBox", "0 0 1000 1000"); svg.setAttribute("preserveAspectRatio", "none");
      line.setAttribute("points", o.d); line.setAttribute("stroke", o.c); line.style.strokeWidth = (o.s || 4) + "px";
      svg.append(line); n.append(svg);
    }
    mk("span", "sbx-grip", n);
    return n;
  }
  function render() {
    nodes.forEach((n, id) => { if (!objects.has(id) || !scene.isOn()) { n.remove(); nodes.delete(id); } });
    if (!scene.isOn()) return;
    objects.forEach((o) => { if (o.k === "text" && nodes.has(o.id) && nodes.get(o.id).textContent !== o.d) { nodes.get(o.id).remove(); nodes.delete(o.id); } });
    objects.forEach((o) => { if (!nodes.has(o.id)) nodes.set(o.id, build(o)); });
    objects.forEach((o) => {
      const n = nodes.get(o.id);
      const tile = !o.p || o.p.startsWith("o-") ? null : scene.tileById(o.p);
      const parent = !o.p ? videoGrid : tile ? layerOf(tile) : nodes.get(o.p);
      if (!parent) return n.remove(); // partage arrêté : gardé, réaffiché à son retour
      if (n.parentNode !== parent) parent.append(n);
      Object.assign(n.style, { left: o.x * 100 + "%", top: o.y * 100 + "%", width: o.w * 100 + "%", height: o.h * 100 + "%" });
      n.classList.toggle("selected", selected.has(o.id));
      n.classList.toggle("locked", !!o.l);
    });
  }

  const bar = mk("div", "sbx-bar", stage);
  const buttons = {};
  const button = (name, label, action) => { const b = mk("button", "", bar); b.type = "button"; b.textContent = label; b.onclick = action; buttons[name] = b; return b; };
  const setTool = (name) => {
    tool = name;
    ["hand", "zone", "pen", "text", "erase"].forEach((t) => buttons[t].setAttribute("aria-pressed", String(t === name)));
    stage.dataset.sbxTool = name;
  };
  button("hand", "Déplacer", () => setTool("hand"));
  button("zone", "Sélection", () => setTool("zone"));
  button("pen", "Pinceau", () => setTool("pen"));
  button("text", "Texte", () => { setTool("text"); words.focus(); });
  const words = mk("input", "sbx-words", bar); words.type = "text"; words.maxLength = 200; words.placeholder = "Texte ou lien https";
  button("web", "Source web", () => {
    if (!editable()) return;
    const u = webUrl(words.value.trim());
    if (!u) { words.focus(); return setMediaStatus("Colle un lien https dans le champ, puis « Source web »."); }
    const area = videoGrid.getBoundingClientRect(), view = stage.getBoundingClientRect();
    trusted.add(u.href);
    create({ id: uid(), k: "web", p: "", d: u.href, c: "", x: (view.left + view.width / 2 - 240 - area.left) / area.width, y: (view.top + view.height / 4 - area.top) / area.height, w: 480 / area.width, h: 270 / area.height });
    words.value = ""; setTool("hand");
  });
  button("edit", "Modifier le texte", () => {
    const t = words.value.trim();
    if (!editable() || !t) return;
    [...selected].map((id) => objects.get(id)).filter((o) => o && o.k === "text" && !o.l).forEach((o) => {
      remember(() => put(o));
      put({ ...o, d: t, w: (o.w * textWidth(t)) / textWidth(o.d) });
    });
  });
  button("erase", "Gomme", () => setTool("erase"));
  const color = mk("input", "", bar); color.type = "color"; color.value = "#ffd400"; color.title = "Couleur du pinceau";
  let picked = false; color.addEventListener("input", () => { picked = true; });
  const myColor = () => { if (!picked && typeof profileColor === "string") color.value = profileColor; };
  const size = mk("select", "", bar); size.title = "Épaisseur du trait";
  [[2, "Fin"], [4, "Moyen"], [8, "Épais"], [16, "Très épais"]].forEach(([v, t]) => size.add(new Option(t, v, v === 4, v === 4)));
  const file = mk("input", "", bar); file.type = "file"; file.accept = "image/*"; file.multiple = true; file.hidden = true;
  button("image", "Image", () => file.click());
  button("link", "Lier", () => relink(true));
  button("unlink", "Délier", () => relink(false));
  const setLock = (l) => editable() && [...selected].map((id) => objects.get(id)).filter((o) => o && (!o.l || !o.by || o.by === localPeerId)).forEach((o) => put({ ...o, l, by: l ? localPeerId : "" }));
  button("lock", "Verrouiller", () => setLock(true));
  button("free", "Déverrouiller", () => setLock(false));
  button("undo", "Annuler", () => editable() && history.pop()?.());
  button("del", "Supprimer", () => erase([...selected]));
  bar.addEventListener("pointerdown", (e) => e.stopPropagation());
  setTool("hand");

  // Lier : chaque objet sélectionné s'accroche au partage ou à l'image situé sous son centre.
  function relink(link) {
    if (!editable()) return;
    [...selected].forEach((id) => {
      const o = objects.get(id), n = nodes.get(id);
      if (!o || o.l || !n || !n.isConnected) return;
      const r = n.getBoundingClientRect();
      let p = "", host = videoGrid;
      if (link) {
        const hit = stage.ownerDocument.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).map((el) => {
          const obj = el.closest(".sbx-img");
          if (obj && !n.contains(obj) && !selected.has(obj.dataset.id)) return { p: obj.dataset.id, host: obj };
          const tile = el.closest(".share-tile, .local-share-tile");
          return tile && scene.idOf(tile.dataset.shareKey) ? { p: scene.idOf(tile.dataset.shareKey), host: layerOf(tile) } : null;
        }).find(Boolean);
        if (!hit) return setMediaStatus("Rien à lier sous cet objet : pose-le sur un partage ou une image.");
        ({ p, host } = hit);
      }
      const h = host.getBoundingClientRect();
      remember(() => put(o));
      put({ ...o, p, x: (r.left - h.left) / h.width, y: (r.top - h.top) / h.height, w: r.width / h.width, h: r.height / h.height });
    });
  }

  // Images : bouton, glisser-déposer ou Ctrl+V. Réduites à 1280 px avant l'envoi.
  // GIF / WebP animé : envoyé tel quel s'il est léger, sinon recompressé sans perdre l'animation.
  const MAX_DATA = 1500000;
  async function animated(f) {
    const codec = window.AvatarAnimCompress;
    if (!codec || !/gif|webp/.test(f.type)) return "";
    const bytes = new Uint8Array(await f.arrayBuffer());
    let info;
    try { info = codec.inspect(bytes); } catch { return ""; }
    if (!info.animated) return "";
    const raw = codec.bytesToDataUrl(bytes, f.type);
    if (raw.length <= MAX_DATA) return raw;
    setMediaStatus("Compression de l’animation…");
    const deps = info.kind === "webp" ? codec.browserDeps() : {};
    if (info.kind === "webp" && !(await codec.canEncodeWebp())) delete deps.encodeStaticWebp;
    const out = await codec.compressAnimated(bytes, { budgetBytes: 1100000, deps });
    setMediaStatus("Animation compressée.");
    return codec.bytesToDataUrl(out.bytes, out.mime);
  }
  async function addImages(files) {
    if (!editable()) return;
    for (const f of [...files].filter((x) => x.type.startsWith("image/"))) {
      const bmp = await createImageBitmap(f).catch(() => null);
      if (!bmp) continue;
      const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = bmp.width * k; c.height = bmp.height * k;
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      let d = "";
      try { d = await animated(f); } catch (error) { setMediaStatus(error.message); continue; }
      if (!d) d = c.toDataURL("image/webp", 0.85);
      if (d.length > MAX_DATA) { setMediaStatus("Image trop lourde."); continue; }
      keepAsset(d);
      // Posée à droite du cadre : rien n'est diffusé tant qu'on ne l'y glisse pas.
      const w = 0.18, h = w * (16 / 9) * (bmp.height / bmp.width);
      const slot = [...objects.values()].filter((o) => o.k === "img" && o.x >= 1).length % 4;
      create({ id: uid(), k: "img", p: "", d, c: "", x: 1.02, y: slot * 0.25, w, h });
    }
  }
  file.onchange = () => { addImages(file.files).then(() => { file.value = ""; }); };
  stage.addEventListener("dragover", (e) => { if (scene.isOn()) e.preventDefault(); });
  stage.addEventListener("drop", (e) => { if (scene.isOn()) { e.preventDefault(); addImages(e.dataTransfer.files); } });
  document.addEventListener("paste", (e) => { if (scene.isOn() && e.clipboardData.files.length) addImages(e.clipboardData.files); });

  document.addEventListener("keydown", (e) => {
    if (!editable() || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && key === "z") history.pop()?.();
    else if (ctrl && key === "d" && selected.size) [...selected].map((i) => objects.get(i)).filter(Boolean).forEach((o) => create({ ...o, l: false, id: uid(), x: o.x + 0.02, y: o.y + 0.02 }));
    else if (key === "delete" && selected.size) erase([...selected]);
    else return;
    e.preventDefault();
  });

  // Gestes (phase de capture : le crayon et la sélection passent avant le déplacement des partages).
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  stage.addEventListener("pointerdown", (e) => {
    myColor();
    if (e.button !== 0 || !editable() || e.target.closest(".sbx-bar, .scene-bar, button, select, input")) return;
    const obj = e.target.closest(".sbx-obj");
    if (tool === "erase") { if (obj) { stop(e); erase([obj.dataset.id]); } return; }
    if (tool === "text" && !obj?.classList.contains("sbx-text")) {
      stop(e);
      const t = words.value.trim();
      if (!t) { words.focus(); return setMediaStatus("Écris d’abord ton texte dans la barre."); }
      const tile = e.target.closest(".share-tile, .local-share-tile"), img = e.target.closest(".sbx-img");
      const id = img ? img.dataset.id : tile && scene.idOf(tile.dataset.shareKey);
      const r = (img || (id ? layerOf(tile) : videoGrid)).getBoundingClientRect(), px = Number(size.value) * 8;
      create({ id: uid(), k: "text", p: id || "", d: t, c: color.value, s: Number(size.value), x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: (px * textWidth(t)) / 100 / r.width, h: px / r.height });
      return;
    }
    if (tool === "pen") {
      const tile = e.target.closest(".share-tile, .local-share-tile");
      const img = e.target.closest(".sbx-img");
      const id = img ? img.dataset.id : tile && scene.idOf(tile.dataset.shareKey);
      const host = img || (id ? layerOf(tile) : videoGrid);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("sbx-live");
      const line = document.createElementNS(svg.namespaceURI, "polyline");
      line.setAttribute("stroke", color.value); line.style.strokeWidth = size.value + "px"; svg.append(line); host.append(svg);
      gesture = { kind: "pen", p: id || "", host, svg, line, points: [] };
    } else if (obj && !(tool === "zone" && objects.get(obj.dataset.id)?.l)) {
      const id = obj.dataset.id;
      if (!selected.has(id)) { if (!e.shiftKey) selected.clear(); selected.add(id); }
      if (objects.get(id)?.k === "text") words.value = objects.get(id).d;
      // Un enfant d'un objet déjà sélectionné suit son parent : on ne le déplace pas deux fois.
      const items = [...selected].map((i) => objects.get(i)).filter((o) => o && !o.l && !selected.has(o.p)).map((o) => ({ o: { ...o }, box: nodes.get(o.id).parentNode.getBoundingClientRect() }));
      gesture = { kind: e.target.classList.contains("sbx-grip") ? "size" : "move", x: e.clientX, y: e.clientY, items };
      render();
    } else if (tool === "zone") {
      selected.clear(); render();
      const area = mk("div", "sbx-marquee", stage);
      gesture = { kind: "zone", x: e.clientX, y: e.clientY, area };
    } else { if (selected.size) { selected.clear(); render(); } return; }
    stop(e);
    stage.setPointerCapture(e.pointerId);
    onMove(e);
  }, true);
  function onMove(e) {
    const g = gesture;
    if (!g) return;
    if (g.kind === "pen") {
      const r = g.host.getBoundingClientRect();
      const b = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
      g.points.push(b);
      g.svg.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
      g.line.setAttribute("points", g.points.map(([x, y]) => x * r.width + "," + y * r.height).join(" "));
    } else if (g.kind === "zone") {
      const s = stage.getBoundingClientRect();
      g.rect = { l: Math.min(g.x, e.clientX), t: Math.min(g.y, e.clientY), r: Math.max(g.x, e.clientX), b: Math.max(g.y, e.clientY) };
      Object.assign(g.area.style, { left: g.rect.l - s.left + "px", top: g.rect.t - s.top + "px", width: g.rect.r - g.rect.l + "px", height: g.rect.b - g.rect.t + "px" });
    } else {
      g.items.forEach(({ o, box }) => {
        const dx = (e.clientX - g.x) / box.width, dy = (e.clientY - g.y) / box.height;
        objects.set(o.id, g.kind === "move" ? { ...o, x: o.x + dx, y: o.y + dy } : { ...o, w: Math.max(0.02, o.w + dx), h: Math.max(0.02, o.h + dy) });
      });
      render();
      sendMoves(g);
    }
  }
  // Envoi léger (position seule, sans l'image) pendant le geste, environ 30 fois par seconde.
  let lastMove = 0;
  function sendMoves(g) {
    const now = Date.now();
    if (now - lastMove < 33) return;
    lastMove = now;
    g.items.forEach(({ o }) => {
      const c = objects.get(o.id);
      if (c) socket.emit("sbx", { t: "move", id: c.id, x: c.x, y: c.y, w: c.w, h: c.h });
    });
  }
  const glides = new WeakMap();
  function moved(m) {
    const o = objects.get(m.id), n = nodes.get(m.id);
    if (!o || gesture?.items?.some((item) => item.o.id === m.id)) return;
    objects.set(o.id, { ...o, x: m.x, y: m.y, w: m.w, h: m.h });
    if (!n) return;
    n.classList.add("scene-glide");
    clearTimeout(glides.get(n));
    glides.set(n, setTimeout(() => n.classList.remove("scene-glide"), 200));
    Object.assign(n.style, { left: m.x * 100 + "%", top: m.y * 100 + "%", width: m.w * 100 + "%", height: m.h * 100 + "%" });
  }
  function onEnd() {
    const g = gesture;
    gesture = null;
    if (!g) return;
    if (g.kind === "pen") {
      g.svg.remove();
      const xs = g.points.map((p) => p[0]), ys = g.points.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(0.004, Math.max(...xs) - x), h = Math.max(0.004, Math.max(...ys) - y);
      const step = Math.ceil(g.points.length / 400);
      const d = g.points.filter((_, i) => i % step === 0 || i === g.points.length - 1).map(([px, py]) => Math.round((px - x) / w * 1000) + "," + Math.round((py - y) / h * 1000)).join(" ");
      create({ id: uid(), k: "draw", p: g.p, d, c: color.value, s: Number(size.value), x, y, w, h });
    } else if (g.kind === "zone") {
      const a = g.rect;
      g.area.remove();
      if (a) nodes.forEach((n, id) => { const r = n.getBoundingClientRect(); if (r.width && r.left < a.r && r.right > a.l && r.top < a.b && r.bottom > a.t) selected.add(id); });
      render();
    } else remember(() => g.items.forEach(({ o }) => put(o))), g.items.forEach(({ o }) => { if (objects.has(o.id)) put(objects.get(o.id)); });
  }
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onEnd);
  stage.addEventListener("pointercancel", onEnd);

  socket.on("sbx", (m) => {
    if (m.t === "move") return moved(m);
    if (m.t === "put") objects.set(m.o.id, m.o);
    if (m.t === "del") drop(m.id);
    if (m.t === "all") { objects.clear(); m.list.forEach((o) => objects.set(o.id, o)); }
    render();
  });
  // Sauvegarde : un fichier qui contient le fond et tous les objets, images comprises.
  button("save", "Sauver la scène", () => {
    const area = videoGrid.getBoundingClientRect();
    // Les partages changent d'identifiant d'une fois à l'autre : ce qui y est accroché est replacé sur le fond.
    const list = [...objects.values()].map((o) => {
      if (!o.p || o.p.startsWith("o-")) return o;
      const r = nodes.get(o.id)?.getBoundingClientRect();
      return r && r.width ? { ...o, p: "", x: (r.left - area.left) / area.width, y: (r.top - area.top) / area.height, w: r.width / area.width, h: r.height / area.height } : { ...o, p: "" };
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ scene: 1, bg: scene.background(), list })], { type: "application/json" }));
    a.download = "scene-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const opener = mk("input", "", bar); opener.type = "file"; opener.accept = ".json,application/json"; opener.hidden = true;
  button("open", "Charger une scène", () => opener.click());
  opener.onchange = async () => {
    const f = opener.files[0];
    if (!f || !editable()) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.scene !== 1 || !Array.isArray(data.list)) throw new Error();
      if (data.bg && (data.bg.color || data.bg.image) && isRoomCreator()) socket.emit("scene", { t: "bg", color: data.bg.color || "", image: data.bg.image || "" });
      const ids = new Map(data.list.map((o) => [o.id, uid()]));
      const add = (parent) => data.list.filter((o) => (o.p || "") === parent).forEach((o) => {
        create({ ...o, id: ids.get(o.id), p: parent ? ids.get(parent) : "" });
        add(o.id);
      });
      add("");
    } catch { setMediaStatus("Ce fichier n’est pas une scène lisible."); }
    opener.value = "";
  };
  // Bibliothèque d'images personnelle (IndexedDB, sur cet appareil).
  const db = new Promise((ok, ko) => {
    const q = indexedDB.open("webrtc-call-scene-assets-v1", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("img");
    q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error);
  });
  db.catch(() => {});
  const store = async (mode) => (await db).transaction("img", mode).objectStore("img");
  const keepAsset = (d) => store("readwrite").then((s) => s.put(d, d.length + ":" + d.slice(-48))).catch(() => setMediaStatus("Image non gardée dans la bibliothèque."));
  const shelf = mk("div", "sbx-assets", bar); shelf.hidden = true;
  async function showAssets() {
    const s = await store("readonly");
    const keys = s.getAllKeys(), values = s.getAll();
    values.onsuccess = () => {
      shelf.replaceChildren(...values.result.map((d, i) => {
        const item = document.createElement("span"), img = mk("img", "", item), del = mk("button", "", item);
        img.src = d; del.type = "button"; del.textContent = "✕"; del.title = "Retirer de la bibliothèque";
        img.onclick = () => {
          if (!editable()) return;
          const area = videoGrid.getBoundingClientRect(), view = stage.getBoundingClientRect(), w = 240 / area.width;
          create({ id: uid(), k: "img", p: "", d, c: "", x: (view.left + view.width / 2 - 120 - area.left) / area.width, y: (view.top + view.height / 3 - area.top) / area.height, w, h: (240 * (img.naturalHeight / img.naturalWidth || 1)) / area.height });
        };
        del.onclick = () => store("readwrite").then((x) => { x.delete(keys.result[i]); item.remove(); });
        return item;
      }));
      if (!values.result.length) shelf.textContent = "Aucune image pour l’instant : ajoute-en avec « Image ».";
    };
  }
  button("assets", "Mes images", () => { shelf.hidden = !shelf.hidden; if (!shelf.hidden) showAssets().catch(() => setMediaStatus("Bibliothèque indisponible.")); });
  // V35.42 : barre compacte. Outils courants en icônes, le reste derrière « ⋯ ».
  const icons = { hand: "✋", zone: "⬚", pen: "🖌", erase: "🧽", text: "T", image: "🖼", undo: "↶", del: "🗑" };
  Object.entries(icons).forEach(([name, icon]) => {
    const b = buttons[name];
    b.title = b.textContent;
    b.setAttribute("aria-label", b.title);
    b.textContent = icon;
  });
  const menu = mk("div", "sbx-more", bar); menu.hidden = true;
  const more = mk("button", "", bar); more.type = "button"; more.textContent = "⋯"; more.title = "Plus d'actions";
  more.setAttribute("aria-label", more.title); more.setAttribute("aria-expanded", "false");
  more.onclick = () => { menu.hidden = !menu.hidden; more.setAttribute("aria-expanded", String(!menu.hidden)); };
  ["web", "edit", "link", "unlink", "lock", "free", "save", "open", "assets"].forEach((name) => menu.append(buttons[name]));
  bar.insertBefore(buttons.erase, buttons.text);
  bar.append(buttons.image, buttons.undo, buttons.del, more, menu, shelf);

  let wasOn = false;
  setInterval(() => {
    const on = scene.isOn();
    bar.hidden = !on || !editable();
    if (on && !wasOn) socket.emit("sbx", { t: "sync" });
    if (!on) setTool("hand");
    wasOn = on;
    if (!gesture) render();
  }, 500);
})();
