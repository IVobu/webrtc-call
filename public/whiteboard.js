// V35.20 : whiteboard collaboratif (dessin, Ctrl+V d'images et GIF).
(function () {
  "use strict";
  const call = document.getElementById("call-screen");
  if (!call || typeof socket === "undefined") return;
  const el = (tag, css, parent) => { const node = document.createElement(tag); node.style.cssText = css; parent.append(node); return node; };
  // V35.24 : le tableau est une tuile de la zone des partages (même déplacement et redimensionnement).
  const panel = el("div", "display:none", videoGrid);
  panel.className = "video-tile share-tile wb-tile";
  const bar = el("div", "", panel); bar.className = "wb-bar";
  // V35.27 : barre compacte (une ligne, icônes), repliable.
  const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const tool = (cls, title, paths) => {
    const node = el("button", "", bar);
    node.type = "button"; node.className = "wb-btn " + cls; node.title = title;
    node.setAttribute("aria-label", title); node.innerHTML = icon(paths);
    return node;
  };
  const grip = el("span", "", bar); grip.className = "wb-grip"; grip.textContent = "⠿"; grip.title = "Déplacer le tableau";
  const swatches = el("span", "", bar); swatches.className = "wb-group";
  const color = el("input", "", swatches); color.type = "color"; color.value = "#e63946";
  color.className = "wb-color"; color.title = "Autre couleur";
  const presets = ["#111111", "#e63946", "#1d6fe0", "#2a9d4b"].map((value) => {
    const dot = el("button", `background:${value}`, swatches);
    dot.type = "button"; dot.className = "wb-dot"; dot.title = "Couleur " + value; dot.setAttribute("aria-label", dot.title);
    dot.onclick = () => { color.value = value; markColor(); };
    return { dot, value };
  });
  const mine = el("button", "", swatches);
  mine.type = "button"; mine.className = "wb-dot wb-mine"; mine.title = "Ma couleur (pinceau)"; mine.setAttribute("aria-label", mine.title);
  swatches.prepend(mine);
  const paintMine = () => { mine.style.background = profileColor; };
  paintMine(); bar.addEventListener("pointerenter", paintMine);
  const markColor = () => presets.forEach((p) => p.dot.classList.toggle("on", p.value === color.value));
  color.oninput = markColor;
  markColor();
  // V35.34 : épinglé (par défaut) = le tableau reste au-dessus de tous les partages.
  const pin = tool("wb-pin", "", '<path d="M9 4h6l-1 6 4 4H6l4-4-1-6ZM12 14v7"/>');
  const PIN_KEY = "webrtc-call-whiteboard-pinned";
  function setPinned(pinned) {
    panel.classList.toggle("wb-pinned", pinned);
    pin.classList.toggle("on", pinned);
    pin.title = pinned ? "Épinglé au-dessus de tout (cliquer pour désépingler)" : "Épingler au-dessus de tout";
    pin.setAttribute("aria-label", pin.title);
    pin.setAttribute("aria-pressed", String(pinned));
  }
  setPinned(localStorage.getItem(PIN_KEY) !== "false");
  pin.onclick = () => {
    const pinned = !panel.classList.contains("wb-pinned");
    setPinned(pinned); localStorage.setItem(PIN_KEY, String(pinned));
  };
  // V35.46 : outils (pinceau, gomme, sélection), tailles prédéfinies et annuler / rétablir.
  const tools = el("span", "", bar); tools.className = "wb-group";
  const toolButton = (cls, title, paths) => { const node = tool(cls, title, paths); tools.append(node); return node; };
  const TOOLS = {
    pen: toolButton("wb-pen", "Pinceau (B)", '<path d="M4 20l4-1L20 7l-3-3L5 16l-1 4ZM14 7l3 3"/>'),
    erase: toolButton("wb-erase", "Gomme (E)", '<path d="M8 20h12M5 16l9-11 6 5-8 10H9l-4-4ZM10 10l6 5"/>'),
    select: toolButton("wb-select", "Zone de sélection (S) : encadrer, puis glisser pour déplacer, Suppr pour effacer", '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M11 4h2M11 20h2M4 11v2M20 11v2"/>'),
    area: toolButton("wb-area", "Zone libre (A) : prend seulement ce qui est dans le carré", '<path d="M3 3h18v18H3zM3 12h18" stroke-dasharray="3 3"/>'),
  };
  const sizes = el("span", "", bar); sizes.className = "wb-group";
  const SIZES = [2, 5, 10, 18, 32];
  const SIZE_KEY = "webrtc-call-whiteboard-size";
  let size = Number(localStorage.getItem(SIZE_KEY));
  if (!(Number.isInteger(size) && size >= 1 && size <= 100)) size = 5;
  // V35.47 : tailles affichées en chiffres, au choix, ou taille libre de 1 à 100 (aucun raccourci clavier).
  const sizeButtons = SIZES.map((value) => {
    const node = el("button", "", sizes);
    node.type = "button"; node.className = "wb-size"; node.title = `Taille ${value}`;
    node.setAttribute("aria-label", node.title);
    node.textContent = value;
    node.onclick = () => setSize(value);
    return node;
  });
  const custom = el("input", "", sizes);
  custom.type = "number"; custom.min = "1"; custom.max = "100"; custom.step = "1";
  custom.className = "wb-custom-size"; custom.title = "Taille personnalisée (1 à 100)";
  custom.setAttribute("aria-label", custom.title);
  function setSize(value, typing) {
    size = Math.min(100, Math.max(1, Math.round(value))); localStorage.setItem(SIZE_KEY, String(size));
    if (!typing) custom.value = size;
    sizeButtons.forEach((node, i) => { node.classList.toggle("on", SIZES[i] === size); node.setAttribute("aria-pressed", String(SIZES[i] === size)); });
  }
  // Pendant la frappe on ne réécrit pas le champ ; à la validation on le ramène entre 1 et 100.
  custom.oninput = () => { const value = Number(custom.value); if (value >= 1 && value <= 100) setSize(value, true); };
  custom.onchange = () => setSize(Number(custom.value) || size);
  custom.onkeydown = (e) => { if (e.key === "Enter") custom.blur(); };
  setSize(size);
  const history = el("span", "", bar); history.className = "wb-group";
  const undoButton = tool("wb-undo", "Annuler (Ctrl+Z)", '<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>');
  const redoButton = tool("wb-redo", "Rétablir (Ctrl+Y ou Ctrl+Maj+Z)", '<path d="m15 7 5 5-5 5M20 12H10a6 6 0 0 0-6 6"/>');
  history.append(undoButton, redoButton);
  const move = tool("wb-move", "Déplacer les images", '<path d="M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3"/>');
  const clear = tool("wb-clear", "Effacer mes dessins (deux clics)", '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>');
  const label = el("label", "", bar); label.className = "wb-opacity"; label.title = "Opacité du fond";
  label.innerHTML = icon('<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor"/>');
  const opacity = el("input", "", label); opacity.type = "range"; opacity.min = "0"; opacity.max = "100"; opacity.value = "15"; // V35.31 : fond à 15 % par défaut
  opacity.setAttribute("aria-label", "Opacité du fond");
  const fold = tool("wb-fold", "Masquer les outils", '<path d="m6 15 6-6 6 6"/>');
  const close = tool("wb-close", "Fermer le tableau", '<path d="M6 6l12 12M18 6 6 18"/>');
  const FOLD_KEY = "webrtc-call-whiteboard-tools-hidden";
  function setFolded(folded) {
    bar.classList.toggle("folded", folded);
    fold.title = folded ? "Afficher les outils" : "Masquer les outils";
    fold.setAttribute("aria-label", fold.title);
    fold.setAttribute("aria-expanded", String(!folded));
  }
  setFolded(localStorage.getItem(FOLD_KEY) === "true");
  fold.onclick = () => {
    const folded = !bar.classList.contains("folded");
    setFolded(folded); localStorage.setItem(FOLD_KEY, String(folded));
  };
  const stage = el("div", "position:relative;flex:1;min-height:0;background:#fff;overflow:hidden", panel);
  // V35.50 : fond fixe et commun, toujours affiché en entier dans la tuile (ni zoom ni défilement).
  const WIDTH = 3200, HEIGHT = 1800, THICK = 2.5; // THICK : traits lisibles une fois le fond réduit
  const world = el("div", `position:absolute;left:0;top:0;width:${WIDTH}px;height:${HEIGHT}px;transform-origin:0 0`, stage);
  const images = el("div", "position:absolute;inset:0", world);
  const canvas = el("canvas", "position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair", world);
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const draw = canvas.getContext("2d");
  // V35.46 : chaque trait est un objet (identifiant, couleur, taille, segments) : on peut l'annuler, le gommer, le déplacer.
  const strokes = new Map();
  const selected = new Set();
  const undoStack = [], redoStack = [];
  const frame = el("div", "position:absolute;display:none;pointer-events:none", world); frame.className = "wb-frame";
  const cursor = el("div", "position:absolute;display:none;pointer-events:none", world); cursor.className = "wb-cursor";
  let pointer = [WIDTH / 2, HEIGHT / 2];
  // V36.22 : chaque élément porte son auteur, la poubelle n'efface que les miens (même après rechargement).
  const AUTHOR_KEY = "webrtc-call-wb-author";
  const me = localStorage.getItem(AUTHOR_KEY) || "u" + Math.random().toString(36).slice(2, 10);
  localStorage.setItem(AUTHOR_KEY, me);
  const ownerOf = (id) => String(id).split("-")[0];
  const uid = (owner = me) => owner + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  const imageOf = (id) => [...images.children].find((i) => i.dataset.id === id);
  const imagePos = (img) => ({ x: parseFloat(img.style.left) * 32, y: parseFloat(img.style.top) * 18, w: parseFloat(img.style.width) * 32, h: img.style.height ? parseFloat(img.style.height) * 18 : undefined });
  function paint(stroke, segs) {
    draw.strokeStyle = stroke.c; draw.lineWidth = stroke.w * THICK; draw.lineCap = "round";
    draw.beginPath();
    segs.forEach(([ax, ay, bx, by]) => { draw.moveTo(ax, ay); draw.lineTo(bx, by); });
    draw.stroke();
  }
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; draw.clearRect(0, 0, WIDTH, HEIGHT); strokes.forEach((s) => paint(s, s.segs)); showFrame(); });
  }
  // État d'un objet (trait ou image), null s'il n'existe pas.
  function snapshot(id) {
    const s = strokes.get(id);
    if (s) return { k: "s", c: s.c, w: s.w, segs: s.segs.map((g) => g.slice()) };
    const img = imageOf(id);
    return img ? { k: "i", data: img.src, ...imagePos(img) } : null;
  }
  function opFor(id, state) {
    if (!state) return { t: "del", id };
    if (state.k === "s") return { t: "set", id, c: state.c, w: state.w, segs: state.segs };
    return { t: imageOf(id) ? "move" : "img", id, data: state.data, x: state.x, y: state.y, w: state.w, h: state.h };
  }
  const put = (id, state) => send(opFor(id, state));
  function apply(op) {
    if (op.t === "clear") {
      strokes.clear(); images.textContent = ""; selected.clear(); draw.clearRect(0, 0, WIDTH, HEIGHT); showFrame();
    }
    if (op.t === "line") {
      const id = String(op.id || "ancien");
      let s = strokes.get(id);
      if (!s) strokes.set(id, s = { c: String(op.c), w: Number(op.w) || 5, segs: [] });
      const seg = [...op.a, ...op.b].map(Number);
      s.segs.push(seg); paint(s, [seg]);
    }
    if (op.t === "set") {
      strokes.set(String(op.id), { c: String(op.c), w: Number(op.w) || 5, segs: op.segs.map((g) => g.slice()) });
      redraw();
    }
    if (op.t === "del") {
      strokes.delete(op.id); selected.delete(op.id); imageOf(op.id)?.remove(); redraw();
    }
    if (op.t === "move") {
      const img = imageOf(op.id);
      if (img) { place(img, op); showFrame(); }
    }
    if (op.t === "img" && /^data:image\//.test(op.data) && !imageOf(String(op.id))) {
      const img = el("img", `position:absolute;touch-action:none;user-select:none;cursor:move`, images);
      img.src = op.data;
      img.dataset.id = String(op.id);
      img.draggable = false;
      img.onload = showFrame;
      place(img, op);
      img.onpointerdown = (e) => {
        const box = img.getBoundingClientRect();
        if (e.button !== 0) return;
        const resize = e.clientX > box.right - 24 && e.clientY > box.bottom - 24;
        const from = point(e);
        const pos = imagePos(img), tall = img.offsetHeight, before = snapshot(img.dataset.id);
        let next = null;
        img.setPointerCapture(e.pointerId);
        img.onpointermove = (ev) => {
          const now = point(ev);
          const dx = now[0] - from[0];
          next = { t: "move", id: img.dataset.id, x: resize ? pos.x : pos.x + dx, y: resize ? pos.y : pos.y + now[1] - from[1], w: resize ? Math.max(20, pos.w + dx) : pos.w, h: pos.h };
          if (resize) next.h = ev.shiftKey ? tall * next.w / pos.w : Math.max(20, tall + now[1] - from[1]);
          apply(next);
        };
        img.onpointerup = img.onpointercancel = () => {
          img.onpointermove = null;
          if (!next) return;
          socket.emit("wb", next);
          remember(new Map([[next.id, before]]));
        };
      };
    }
  }
  // Historique : mes actions seulement. "before" : Map identifiant -> état avant l'action.
  function remember(before) {
    const changes = [...before].map(([id, state]) => ({ id, before: state, after: snapshot(id) }));
    if (!changes.length) return;
    undoStack.push(changes);
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
    syncHistory();
  }
  function syncHistory() { undoButton.disabled = !undoStack.length; redoButton.disabled = !redoStack.length; }
  function travel(from, to, side) {
    if (gesture) return;
    const changes = from.pop();
    if (!changes) return;
    changes.forEach((change) => put(change.id, change[side]));
    to.push(changes);
    syncHistory();
  }
  const undo = () => travel(undoStack, redoStack, "before");
  const redo = () => travel(redoStack, undoStack, "after");
  undoButton.onclick = undo; redoButton.onclick = redo;
  syncHistory();
  // Sélection.
  function boundsOf(id) {
    const s = strokes.get(id);
    if (s) {
      const xs = s.segs.flatMap((g) => [g[0], g[2]]), ys = s.segs.flatMap((g) => [g[1], g[3]]);
      if (!xs.length) return null;
      const r = s.w * THICK / 2;
      return [Math.min(...xs) - r, Math.min(...ys) - r, Math.max(...xs) + r, Math.max(...ys) + r];
    }
    const img = imageOf(id);
    if (!img) return null;
    const p = imagePos(img);
    return [p.x, p.y, p.x + p.w, p.y + img.offsetHeight];
  }
  function selectionBounds() {
    const all = [...selected].map(boundsOf).filter(Boolean);
    if (!all.length) return null;
    return [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))];
  }
  // V35.50 : un cadre par objet sélectionné ; "frame" ne sert qu'au rectangle en cours de tracé.
  const marks = el("div", "position:absolute;inset:0;pointer-events:none", world);
  const place4 = (node, b) => Object.assign(node.style, { left: b[0] + "px", top: b[1] + "px", width: b[2] - b[0] + "px", height: b[3] - b[1] + "px" });
  function showFrame(box) {
    frame.style.display = Array.isArray(box) ? "block" : "none";
    if (Array.isArray(box)) place4(frame, box);
    marks.textContent = "";
    selected.forEach((id) => {
      const b = boundsOf(id);
      if (!b) return;
      const mark = el("div", "position:absolute", marks); mark.className = "wb-frame"; place4(mark, b);
    });
    const all = selectionBounds();
    if (all) { const handle = el("div", "position:absolute", marks); handle.className = "wb-handle"; place4(handle, [all[2] - 8 / scale, all[3] - 8 / scale, all[2] + 8 / scale, all[3] + 8 / scale]); }
  }
  // L'objet sous le pointeur : le trait le plus récent, sinon l'image du dessus.
  function objectAt([px, py]) {
    const near = ([ax, ay, bx, by], reach) => {
      const dx = bx - ax, dy = by - ay;
      const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(px - ax - dx * t, py - ay - dy * t) <= reach;
    };
    const stroke = [...strokes].reverse().find(([, s]) => s.segs.some((g) => near(g, s.w * THICK / 2 + 8 / scale)));
    if (stroke) return stroke[0];
    return [...images.children].reverse().map((i) => i.dataset.id).find((id) => {
      const b = boundsOf(id);
      return px >= b[0] && px <= b[2] && py >= b[1] && py <= b[3];
    });
  }
  // Le rectangle prend en entier tout objet qu'il touche.
  function selectIn([x1, y1, x2, y2]) {
    selected.clear();
    [...strokes.keys(), ...[...images.children].map((i) => i.dataset.id)].forEach((id) => {
      const s = strokes.get(id), b = boundsOf(id);
      if (s ? s.segs.some((g) => clip(g, [x1, y1, x2, y2])) : b && b[0] <= x2 && b[2] >= x1 && b[1] <= y2 && b[3] >= y1) selected.add(id);
    });
    showFrame();
  }
  // Découpe les traits au bord du carré : seule la partie intérieure est sélectionnée.
  function clip([ax, ay, bx, by], [x1, y1, x2, y2]) {
    const dx = bx - ax, dy = by - ay;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - x1], [dx, x2 - ax], [-dy, ay - y1], [dy, y2 - ay]]) {
      if (!p) { if (q < 0) return null; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
    }
    if (t0 > t1) return null;
    const at = (t) => [Math.round(ax + dx * t), Math.round(ay + dy * t)];
    const out = [];
    if (t0 > 0) out.push([ax, ay, ...at(t0)]);
    if (t1 < 1) out.push([...at(t1), bx, by]);
    return { inside: [...at(t0), ...at(t1)], out };
  }
  function cutArea(rect) {
    selected.clear();
    const before = new Map();
    [...strokes].forEach(([id, s]) => {
      const inside = [], outside = [];
      s.segs.forEach((g) => { const part = clip(g, rect); if (part) { inside.push(part.inside); outside.push(...part.out); } else outside.push(g); });
      if (!inside.length) return;
      if (!outside.length) return selected.add(id);
      const piece = uid(ownerOf(id));
      before.set(id, snapshot(id)); before.set(piece, null);
      put(id, { k: "s", c: s.c, w: s.w, segs: outside });
      put(piece, { k: "s", c: s.c, w: s.w, segs: inside });
      selected.add(piece);
    });
    [...images.children].forEach((i) => {
      const b = boundsOf(i.dataset.id), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
      if (x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3]) selected.add(i.dataset.id);
    });
    remember(before); showFrame();
  }
  // Copier / coller la sélection.
  let clip_ = null;
  function copySelection(e) {
    if (!focused || !selected.size) return;
    const b = selectionBounds();
    clip_ = { x: b[0], y: b[1], items: [...selected].map(snapshot).filter(Boolean) };
    e.clipboardData.setData("text/plain", "wb-selection");
    e.preventDefault();
  }
  function pasteSelection() {
    const before = new Map();
    selected.clear();
    clip_.items.forEach((state) => {
      const id = uid();
      before.set(id, null); put(id, shifted(id, state, Math.round(pointer[0] - clip_.x), Math.round(pointer[1] - clip_.y))); selected.add(id);
    });
    remember(before); setTool(mode === "select" ? "select" : "area"); showFrame();
  }
  function removeSelection() {
    if (!selected.size || gesture) return;
    const before = new Map([...selected].map((id) => [id, snapshot(id)]));
    [...selected].forEach((id) => put(id, null));
    remember(before);
  }
  // Gomme : retire la partie des segments située dans le disque (le reste du trait est conservé).
  function cut([ax, ay, bx, by], [px, py], r) {
    const dx = bx - ax, dy = by - ay, fx = ax - px, fy = ay - py;
    const a = dx * dx + dy * dy;
    if (!a) return fx * fx + fy * fy <= r * r ? [] : null;
    const b = 2 * (fx * dx + fy * dy), d = b * b - 4 * a * (fx * fx + fy * fy - r * r);
    if (d <= 0) return null;
    const t1 = (-b - Math.sqrt(d)) / (2 * a), t2 = (-b + Math.sqrt(d)) / (2 * a);
    if (t2 <= 0 || t1 >= 1) return null;
    const at = (t) => [Math.round(ax + dx * t), Math.round(ay + dy * t)];
    const rest = [];
    if (t1 > 0) rest.push([ax, ay, ...at(t1)]);
    if (t2 < 1) rest.push([...at(t2), bx, by]);
    return rest;
  }
  function eraseAt(p, before, changed) {
    strokes.forEach((s, id) => {
      const r = (size * 2 + s.w / 2) * THICK;
      let hit = false;
      const segs = [];
      s.segs.forEach((g) => { const rest = cut(g, p, r); if (rest) { hit = true; segs.push(...rest); } else segs.push(g); });
      if (!hit) return;
      if (!before.has(id)) before.set(id, snapshot(id));
      s.segs = segs; changed.add(id); redraw();
    });
  }
  function place(img, op) {
    img.style.left = Number(op.x) / 32 + "%"; img.style.top = Number(op.y) / 18 + "%"; img.style.width = Number(op.w || 480) / 32 + "%";
    img.style.height = op.h ? Number(op.h) / 18 + "%" : "";
  }
  let mode = "pen";
  let gesture = null;
  let moving = false;
  function syncButtons() {
    Object.entries(TOOLS).forEach(([name, node]) => { const on = !moving && mode === name; node.classList.toggle("on", on); node.setAttribute("aria-pressed", String(on)); });
    move.classList.toggle("on", moving);
    move.title = moving ? "Revenir au dessin" : "Déplacer / redimensionner les images";
    move.setAttribute("aria-pressed", String(moving));
    canvas.style.pointerEvents = moving ? "none" : "auto";
    canvas.style.cursor = mode === "select" || mode === "area" ? "default" : mode === "erase" ? "none" : "crosshair";
    images.title = moving ? "Glisser pour déplacer, coin bas droit pour redimensionner" : "";
    cursor.style.display = "none";
  }
  function setTool(next) { mode = next; moving = false; if (next !== "select" && next !== "area") { selected.clear(); showFrame(); } syncButtons(); }
  Object.entries(TOOLS).forEach(([name, node]) => { node.onclick = () => setTool(name); });
  move.onclick = () => { moving = !moving; selected.clear(); showFrame(); syncButtons(); };
  syncButtons();
  opacity.oninput = () => {
    const a = opacity.value / 100;
    stage.style.background = `rgba(255,255,255,${a})`;
    stage.style.outline = a < 0.3 ? "1px dashed #888" : "none";
  };
  opacity.oninput();
  const send = (op) => { apply(op); socket.emit("wb", op); };
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * WIDTH / r.width), Math.round((e.clientY - r.top) * HEIGHT / r.height)]; };
  function showCursor(p) {
    cursor.style.display = mode === "erase" && !moving ? "block" : "none";
    Object.assign(cursor.style, { left: p[0] - size * 2 * THICK + "px", top: p[1] - size * 2 * THICK + "px", width: size * 4 * THICK + "px", height: size * 4 * THICK + "px" });
  }
  function shifted(id, state, dx, dy) {
    if (state.k === "i") return { ...state, x: state.x + dx, y: state.y + dy };
    return { ...state, segs: state.segs.map(([ax, ay, bx, by]) => [ax + dx, ay + dy, bx + dx, by + dy]) };
  }
  // Déplacement : aperçu local pendant le glisser, envoi aux autres au relâchement.
  function preview(dx, dy) {
    const b = gesture.scale;
    // Redimensionnement libre depuis le coin haut gauche ; Maj garde les proportions.
    let fx = b ? Math.max(0.05, (b[2] - b[0] + dx) / (b[2] - b[0] || 1)) : 1, fy = b ? Math.max(0.05, (b[3] - b[1] + dy) / (b[3] - b[1] || 1)) : 1;
    if (gesture.keep) fx = fy = Math.max(fx, fy);
    const x = (v) => Math.round(b[0] + (v - b[0]) * fx), y = (v) => Math.round(b[1] + (v - b[1]) * fy);
    gesture.before.forEach((state, id) => {
      if (!state) return;
      let next = b ? null : shifted(id, state, dx, dy);
      if (b) next = state.k === "i" ? { ...state, x: x(state.x), y: y(state.y), w: state.w * fx, h: (state.h || imageOf(id).offsetHeight) * fy } : { ...state, segs: state.segs.map(([ax, ay, cx, cy]) => [x(ax), y(ay), x(cx), y(cy)]) };
      apply(opFor(id, next));
    });
    gesture.offset = [dx, dy];
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || gesture) return;
    const p = point(e);
    canvas.setPointerCapture(e.pointerId);
    if (mode === "pen") {
      gesture = { kind: "pen", last: p, id: uid() };
    } else if (mode === "erase") {
      gesture = { kind: "erase", last: p, before: new Map(), changed: new Set() };
      eraseAt(p, gesture.before, gesture.changed); showCursor(p);
    } else {
      const hit = objectAt(p), b = selectionBounds();
      const inSelection = b && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
      const resizing = b && Math.hypot(p[0] - b[2], p[1] - b[3]) <= 14 / scale;
      if (!resizing && (mode === "area" ? !inSelection : hit ? !selected.has(hit) : !inSelection)) {
        selected.clear();
        if (hit && mode === "select") selected.add(hit);
        showFrame();
      }
      gesture = selected.size
        ? { kind: "drag", scale: resizing ? b : null, from: p, offset: [0, 0], before: new Map([...selected].map((id) => [id, snapshot(id)])) }
        : { kind: "box", from: p };
    }
  };
  canvas.onpointermove = (e) => {
    pointer = point(e);
    showCursor(pointer);
    if (!gesture) return;
    if (gesture.kind === "pen") {
      send({ t: "line", id: gesture.id, a: gesture.last, b: pointer, c: color.value, w: size });
      gesture.last = pointer;
    } else if (gesture.kind === "erase") {
      // Points intermédiaires : un geste rapide ne laisse pas de trous.
      const [ax, ay] = gesture.last, steps = Math.max(1, Math.ceil(Math.hypot(pointer[0] - ax, pointer[1] - ay) / size));
      for (let i = 1; i <= steps; i += 1) eraseAt([ax + (pointer[0] - ax) * i / steps, ay + (pointer[1] - ay) * i / steps], gesture.before, gesture.changed);
      gesture.last = pointer;
    } else if (gesture.kind === "drag") {
      gesture.keep = e.shiftKey; preview(pointer[0] - gesture.from[0], pointer[1] - gesture.from[1]);
    } else {
      const f = gesture.from;
      gesture.box = [Math.min(f[0], pointer[0]), Math.min(f[1], pointer[1]), Math.max(f[0], pointer[0]), Math.max(f[1], pointer[1])];
      showFrame(gesture.box);
    }
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    const done = gesture;
    gesture = null;
    if (!done) return;
    if (done.kind === "pen" && strokes.has(done.id)) remember(new Map([[done.id, null]]));
    if (done.kind === "erase" && done.changed.size) {
      done.changed.forEach((id) => { const s = strokes.get(id); put(id, s.segs.length ? snapshot(id) : null); });
      remember(done.before);
    }
    if (done.kind === "drag" && (done.offset[0] || done.offset[1])) {
      done.before.forEach((state, id) => { const now = snapshot(id); if (now) socket.emit("wb", opFor(id, now)); });
      remember(done.before);
    }
    if (done.kind === "box") { if (done.box) (mode === "area" ? cutArea : selectIn)(done.box); else showFrame(); }
  };
  canvas.onpointerleave = () => { cursor.style.display = "none"; };
  // Clavier : seulement si le dernier clic était dans le tableau (sinon Ctrl+Z reste à la scène).
  let focused = false;
  const onFocus = (e) => { focused = panel.contains(e.target); };
  function onKey(e) {
    if (!focused || panel.style.display === "none" || !panel.isConnected) return;
    if (e.target.closest?.("input:not([type=range]):not([type=color]), textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && key === "z" && !e.shiftKey) undo();
    else if (ctrl && (key === "y" || key === "z")) redo();
    else if (ctrl || e.altKey) return;
    else if (key === "delete" || key === "backspace") removeSelection();
    else if (key === "escape" && selected.size) { selected.clear(); showFrame(); }
    else if (key === "b") setTool("pen");
    else if (key === "e") setTool("erase");
    else if (key === "s") setTool("select");
    else if (key === "a") setTool("area");
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  const bindKeys = (doc) => { doc.addEventListener("pointerdown", onFocus, true); doc.addEventListener("keydown", onKey, true); doc.addEventListener("copy", copySelection, true); };
  bindKeys(document);
  [bar, stage].forEach((zone) => ["pointerdown", "dblclick", "wheel"].forEach((type) => zone.addEventListener(type, (e) => { // La barre elle-même laisse passer : glisser déplace la fenêtre, double-clic = plein écran.
    if (zone === bar && type !== "wheel" && !e.target.closest("button, input, label")) return;
    e.stopPropagation(); })));
  // V36.11 : fond fixe ancré à la zone des partages ; la tuile n'est qu'une fenêtre posée dessus.
  let scale = 1;
  const view = { x: 0, y: 0, s: 0 };
  const views = new Map();
  let followed = null, timer = 0, sent = "", last = null, auto = true;
  const MODE_KEY = "webrtc-call-whiteboard-resize-mode";
  let zooming = localStorage.getItem(MODE_KEY) === "true";
  const modeButton = tool("wb-mode", "", '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>');
  const resetView = tool("wb-home", "Remettre le tableau par défaut (fenêtre et vue)", '<path d="M4 11 12 4l8 7M6 10v10h12V10"/>');
  function paintMode() {
    modeButton.classList.toggle("on", zooming);
    modeButton.title = zooming ? "Mode taille : redimensionner la fenêtre change la taille du tableau" : "Mode fenêtre : le tableau reste fixe (cliquer pour le mode taille)";
    modeButton.setAttribute("aria-label", modeButton.title); modeButton.setAttribute("aria-pressed", String(zooming));
  }
  bar.insertBefore(modeButton, fold); bar.insertBefore(resetView, fold);
  paintMode();
  // Clic à travers : seule la barre d'outils reste cliquable.
  const through = tool("wb-through-btn", "Cliquer à travers le tableau (partages et options derrière)", '<path d="M8 3l10 10h-6l-4 4zM4 21h2M10 21h2M16 21h2"/>');
  through.setAttribute("aria-pressed", "false");
  through.onclick = () => {
    const on = panel.classList.toggle("wb-through");
    through.classList.toggle("on", on); through.setAttribute("aria-pressed", String(on));
  };
  bar.insertBefore(through, fold);
  // V36.17 : mode fenêtre (défaut) = tout le tableau tient dans la fenêtre ; sinon fond fixe.
  const CARRY_KEY = "webrtc-call-whiteboard-window-mode";
  let carry = localStorage.getItem(CARRY_KEY) !== "false";
  // Mode fenêtre : zoom par rapport à « tout visible » et point du tableau au centre.
  const inner = { z: 1, cx: WIDTH / 2, cy: HEIGHT / 2 };
  const fit = (w, h) => Math.min(w / WIDTH, h / HEIGHT);
  const resetInner = () => { inner.z = 1; inner.cx = WIDTH / 2; inner.cy = HEIGHT / 2; };
  const carryButton = tool("wb-carry", "", '<path d="M3 3h18v18H3zM12 7v10M7 12h10M10 9l2-2 2 2M10 15l2 2 2-2M9 10l-2 2 2 2M15 10l2 2-2 2"/>');
  bar.insertBefore(carryButton, resetView); bar.insertBefore(modeButton, resetView);
  function paintCarry() {
    carryButton.classList.toggle("on", carry);
    carryButton.title = carry ? "Tableau entier : il suit la taille de la fenêtre (cliquer pour un fond fixe)" : "Fond fixe (cliquer pour voir le tableau entier dans la fenêtre)";
    carryButton.setAttribute("aria-label", carryButton.title); carryButton.setAttribute("aria-pressed", String(carry));
    modeButton.style.display = carry ? "none" : "";
  }
  paintCarry();
  carryButton.onclick = () => { carry = !carry; localStorage.setItem(CARRY_KEY, String(carry)); resetInner(); auto = true; last = null; followed = null; paintCarry(); layout(); };
  modeButton.onclick = () => { zooming = !zooming; localStorage.setItem(MODE_KEY, String(zooming)); paintMode(); };
  panel.addEventListener("pointerdown", (e) => { if (zooming && e.target.closest(".share-resize-handle")) auto = false; }, true);
  const anchorRect = () => (panel.closest("#share-stage") || panel.ownerDocument.documentElement).getBoundingClientRect();
  // La fenêtre ne peut jamais montrer l'extérieur du tableau.
  // Un tableau plus petit que la fenêtre (mode fenêtre) est centré.
  const clampTo = (v, size, board) => board <= size ? (size - board) / 2 : Math.min(0, Math.max(size - board, v));
  function layout() {
    const r = stage.getBoundingClientRect(), a = anchorRect();
    const w = r.width, h = r.height;
    if (!w || !h) return;
    if (carry) {
      view.s = fit(w, h) * inner.z;
      view.x = r.left - a.left + w / 2 - inner.cx * view.s; view.y = r.top - a.top + h / 2 - inner.cy * view.s;
    } else {
      const resized = last && (Math.abs(a.width - last.aw) > 0.5 || Math.abs(a.height - last.ah) > 0.5);
      const left = r.left - a.left, top = r.top - a.top;
      if (auto || !view.s) {
        view.s = Math.max(a.width / WIDTH, a.height / HEIGHT);
        view.x = (a.width - WIDTH * view.s) / 2; view.y = (a.height - HEIGHT * view.s) / 2;
      }
      if (!auto && zooming && last && !resized && (Math.abs(w - last.w) > 0.5 || Math.abs(h - last.h) > 0.5)) {
        const k = Math.hypot(w, h) / Math.hypot(last.w, last.h);
        view.s = last.s * k; view.x = r.left - a.left + last.tx * k; view.y = r.top - a.top + last.ty * k;
      }
      view.s = Math.max(view.s, w / WIDTH, h / HEIGHT);
    }
    scale = view.s;
    const tx = clampTo(a.left + view.x - r.left, w, WIDTH * scale), ty = clampTo(a.top + view.y - r.top, h, HEIGHT * scale);
    last = { w, h, s: scale, tx, ty, aw: a.width, ah: a.height };
    const k = stage.offsetWidth ? r.width / stage.offsetWidth : 1; // scène mise à l'échelle
    world.style.transform = `translate(${tx / k}px, ${ty / k}px) scale(${scale / k})`;
    marks.style.setProperty("--wb-line", `${2 / scale}px`);
    frame.style.borderWidth = `${2 / scale}px`;
    if (!followed) share();
  }
  // Après un geste volontaire, la position retenue est celle qui est réellement affichée.
  function commit() {
    const r = stage.getBoundingClientRect(), a = anchorRect();
    view.x = r.left - a.left + last.tx; view.y = r.top - a.top + last.ty;
    if (carry) { inner.cx = (last.w / 2 - last.tx) / scale; inner.cy = (last.h / 2 - last.ty) / scale; }
  }
  function publish() {
    followed = null;
    share();
  }
  // Ma vue part toute seule, pour qu'on puisse la suivre même si je n'ai rien touché.
  function share() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!last) return;
      const view_ = { t: "view", cx: (last.w / 2 - last.tx) / scale, cy: (last.h / 2 - last.ty) / scale, vw: last.w / scale, max: panel.classList.contains("share-maximized"), ...(shareLayouts.get("whiteboard") || { x: 0, y: 0, w: 1, h: 1 }) };
      const text = JSON.stringify(view_);
      if (text !== sent) { sent = text; socket.emit("wb", view_); }
    }, 100);
  }
  resetView.onclick = () => {
    auto = true; last = null; followed = null; resetInner();
    if (!panel.classList.contains("share-maximized")) shareLayouts.set("whiteboard", applyShareLayout(panel, { x: 0, y: 0, w: 1, h: 1 }));
    layout(); publish(); };
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 1) return;
    e.preventDefault(); e.stopPropagation();
    let x = e.clientX, y = e.clientY;
    stage.setPointerCapture(e.pointerId);
    stage.onpointermove = (m) => {
      auto = false;
      if (carry) { inner.cx -= (m.clientX - x) / scale; inner.cy -= (m.clientY - y) / scale; }
      else { view.x += m.clientX - x; view.y += m.clientY - y; }
      x = m.clientX; y = m.clientY; layout(); commit(); publish();
    };
    stage.onpointerup = stage.onpointercancel = () => { stage.onpointermove = null; };
  }, true);
  stage.addEventListener("contextmenu", (e) => e.preventDefault());
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!last) return;
    const r = stage.getBoundingClientRect(), a = anchorRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const next = Math.max(carry ? fit(last.w, last.h) : Math.max(last.w / WIDTH, last.h / HEIGHT), Math.min(4, scale * (e.deltaY > 0 ? 1 / 1.15 : 1.15)));
    view.x = r.left - a.left + px - (px - last.tx) * next / scale;
    view.y = r.top - a.top + py - (py - last.ty) * next / scale;
    // En dézoomant jusqu'à la taille de base, on retrouve la vue de base.
    const base = Math.max(a.width / WIDTH, a.height / HEIGHT);
    auto = e.deltaY > 0 && scale > base * 1.001 && next <= base * 1.001;
    if (carry) {
      inner.z = next / fit(last.w, last.h);
      inner.cx = (px - last.tx) / scale + (last.w / 2 - px) / next;
      inner.cy = (py - last.ty) / scale + (last.h / 2 - py) / next;
    }
    view.s = next; layout(); commit(); showFrame(); publish();
  }, { passive: false });
  function copyView() {
    const other = views.get(followed);
    if (!other) return;
    if (Boolean(other.max) !== panel.classList.contains("share-maximized")) toggleShareTileMaximized(panel);
    if (!other.max) shareLayouts.set("whiteboard", applyShareLayout(panel, other));
    const r = stage.getBoundingClientRect(), a = anchorRect();
    if (!r.width) return;
    auto = false;
    view.s = r.width / other.vw;
    view.x = r.left - a.left + r.width / 2 - other.cx * view.s;
    view.y = r.top - a.top + r.height / 2 - other.cy * view.s;
    inner.z = Math.max(1, view.s / fit(r.width, r.height)); inner.cx = other.cx; inner.cy = other.cy;
    last = null; layout();
  }
  window.followWhiteboard = (peer) => {
    if (!box.checked) box.click();
    if (panel.style.display === "none" || !panel.isConnected) show(true);
    followed = peer; copyView();
    if (!views.has(peer)) setMediaStatus("Son tableau n'est pas encore ouvert : ta vue suivra dès qu'il l'ouvre.");
  };
  new ResizeObserver(layout).observe(stage);
  new MutationObserver(layout).observe(panel, { attributes: true, attributeFilter: ["style", "class"] });
  window.addEventListener("resize", layout);
  layout();
  // Pinceau : ma couleur de profil, tant que je n'en ai pas choisi une autre.
  let picked = false;
  swatches.addEventListener("input", () => { picked = true; });
  swatches.addEventListener("click", (e) => { if (e.target !== mine) { picked = true; mine.classList.remove("on"); } });
  mine.onclick = () => { picked = false; paintMine(); myColor(); setTool("pen"); };
  const myColor = () => { paintMine(); mine.classList.toggle("on", !picked); if (!picked) { color.value = profileColor; markColor(); } };
  canvas.addEventListener("pointerdown", myColor, true);
  const KEY = "webrtc-call-whiteboard-v1";
  const box = document.getElementById("whiteboard-enabled");
  const button = document.getElementById("whiteboard-btn");
  function show(visible) {
    sent = "";
    panel.style.display = visible ? "flex" : "none";
    button.classList.toggle("active", visible);
    button.setAttribute("aria-pressed", String(visible));
    if (!visible) return;
    // V35.31 : quitter un appel retirait la tuile de la page ; on la remet.
    if (!panel.isConnected) videoGrid.append(panel);
    registerShareTile(panel, "whiteboard");
    // V36.9 : à l'ouverture, le tableau prend toute la zone des partages.
    shareLayouts.set("whiteboard", applyShareLayout(panel, { x: 0, y: 0, w: 1, h: 1 }));
    myColor();
    layout();
    apply({ t: "clear" }); socket.emit("wb", { t: "sync" });
  }
  box.checked = localStorage.getItem(KEY) === "true";
  button.hidden = !box.checked;
  box.onchange = () => { localStorage.setItem(KEY, String(box.checked)); button.hidden = !box.checked; if (!box.checked) show(false); };
  button.onclick = () => show(panel.style.display === "none" || !panel.isConnected);
  let confirmTimer = null;
  const resetClear = () => { clearTimeout(confirmTimer); clear.classList.remove("confirm"); clear.title = "Effacer mes dessins (deux clics)"; };
  clear.onclick = () => {
    if (clear.classList.contains("confirm")) {
      const ids = [...strokes.keys(), ...[...images.children].map((i) => i.dataset.id)].filter((id) => ownerOf(id) === me);
      const before = new Map(ids.map((id) => [id, snapshot(id)]));
      ids.forEach((id) => send({ t: "del", id })); remember(before); resetClear(); return;
    }
    clear.classList.add("confirm"); clear.title = "Cliquer encore pour effacer mes dessins";
    confirmTimer = setTimeout(resetClear, 3000);
  };
  close.onclick = () => show(false);
  socket.on("wb", (op) => {
    if (op.t === "view") { views.set(op.peer, op); if (op.peer === followed) copyView(); return; }
    if (op.t === "clear") { undoStack.length = 0; redoStack.length = 0; syncHistory(); }
    apply(op);
  });
  function onPaste(e) {
    if (panel.style.display === "none") return;
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (!file) {
      if (focused && clip_ && e.clipboardData.getData("text/plain") === "wb-selection") { e.preventDefault(); e.stopImmediatePropagation(); pasteSelection(); }
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    if (file.size > 3 * 1024 * 1024) { alert("Image trop lourde (3 Mo maximum)."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const id = uid();
      send({ t: "img", id, data: reader.result, x: pointer[0], y: pointer[1] });
      remember(new Map([[id, null]]));
    };
    reader.readAsDataURL(file);
  }
  document.addEventListener("paste", onPaste, true);
  panel.bindWindow = (doc) => { doc.addEventListener("paste", onPaste, true); bindKeys(doc); };
})();
