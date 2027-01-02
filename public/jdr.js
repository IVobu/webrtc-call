// V36.30 : mode JDR (étape 1). Plateau séparé de la scène partagée : le MJ crée les personnages,
// les attribue aux joueurs, les verrouille et autorise ou non leur déplacement et leur orientation.
(function () {
  "use strict";
  if (typeof socket === "undefined") return;
  const make = (tag, props = {}, parent) => {
    const node = Object.assign(document.createElement(tag), props);
    if (parent) parent.append(node);
    return node;
  };
  const button = (text, parent, onClick) => {
    const node = make("button", { type: "button", textContent: text, className: "btn btn-secondary btn-small" }, parent);
    node.addEventListener("click", onClick);
    return node;
  };
  const send = (message) => socket.emit("jdr", message);

  let curtain = false, on = false, hidden = false, tokens = new Map(), players = [], selected = "", synced = "";
  let bg = { color: "", image: "" };
  let zoom = 1, pan = { x: 0, y: 0 }, dragging = "";

  const opener = button("Mode JDR", document.body, () => {
    if (on) { hidden = !hidden; return render(); }
    hidden = false;
    send({ t: "on" });
  });
  opener.classList.add("jdr-open");
  const panel = make("section", { className: "jdr-panel" }, document.body);
  panel.setAttribute("aria-label", "Mode JDR");
  const bar = make("div", { className: "jdr-bar" }, panel);
  make("strong", { textContent: "Mode JDR" }, bar);
  const role = make("span", {}, bar);
  button("⌂ Recentrer", bar, () => { zoom = 1; pan = { x: 0, y: 0 }; view(); });
  const color = make("input", { type: "color", value: "#1d2b1f", title: "Couleur du fond" }, bar);
  color.addEventListener("change", () => send({ t: "bg", color: color.value }));
  const file = make("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true }, bar);
  const mapButton = button("Carte (image)", bar, () => file.click());
  const clearButton = button("Retirer le fond", bar, () => send({ t: "bg" }));
  const turnButton = button("Nouveau tour", bar, () => send({ t: "turns" }));
  const curtainButton = button("Rideau", bar, () => send({ t: "curtain", on: !curtain }));
  curtainButton.title = "Cache tout le plateau aux joueurs pendant que tu prépares";
  const stopButton = button("Arrêter le JDR", bar, () => send({ t: "off" }));
  button("Fermer la fenêtre", bar, () => { hidden = true; render(); });
  const body = make("div", { className: "jdr-body" }, panel);
  const area = make("div", { className: "jdr-area" }, body);
  const board = make("div", { className: "jdr-board" }, area);
  const notice = make("p", { className: "jdr-notice", textContent: "Le MJ prépare la scène…" }, area);
  const side = make("div", { className: "jdr-side" }, body);
  const list = make("div", {}, side);
  const form = make("div", { className: "jdr-add" }, side);
  const nameInput = make("input", { type: "text", maxLength: 24, placeholder: "Nom du personnage" }, form);
  const add = () => { if (nameInput.value.trim()) { send({ t: "add", name: nameInput.value }); nameInput.value = ""; } };
  nameInput.addEventListener("keydown", (event) => { if (event.key === "Enter") add(); });
  button("Ajouter", form, add);

  // --- Réserve du MJ : scènes et images gardées sur SON ordinateur, envoyées seulement quand il les appelle. ---
  const library = make("div", { className: "jdr-library" }, side);
  make("strong", { textContent: "Réserve (toi seul)" }, library);
  const saveRow = make("div", { className: "jdr-add" }, library);
  const sceneName = make("input", { type: "text", maxLength: 40, placeholder: "Nom de la scène" }, saveRow);
  const sceneList = make("div", {}, library), assetList = make("div", {}, library), soundList = make("div", {}, library);
  let store = { scenes: [], assets: [], sounds: [] };
  const libraryStatus = make("p", {}, library);
  libraryStatus.setAttribute("role", "status");
  const db = new Promise((resolve, reject) => {
    const open = indexedDB.open("webrtc-jdr", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("library");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const access = async (mode, action) => {
    const base = await db;
    return new Promise((resolve, reject) => {
      const transaction = base.transaction("library", mode), request = action(transaction.objectStore("library"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  };
  // Tant que la lecture n'a pas réussi, on n'écrit pas : la réserve enregistrée serait écrasée.
  let loaded = false;
  const ready = access("readonly", (s) => s.get("all")).then((data) => { if (data) store = { sounds: [], ...data }; loaded = true; drawLibrary(); })
    .catch((error) => { console.error(error); libraryStatus.textContent = "Réserve illisible sur ce navigateur."; });
  async function keep(message) {
    drawLibrary();
    await ready;
    if (!loaded) return;
    try { await access("readwrite", (s) => s.put(store, "all")); libraryStatus.textContent = message; }
    catch (error) { console.error(error); libraryStatus.textContent = "Enregistrement impossible (stockage plein ?)."; }
  }
  button("Enregistrer la scène", saveRow, async () => {
    await ready;
    const name = sceneName.value.trim() || "Scène " + (store.scenes.length + 1);
    const saved = [...tokens.values()].map(({ id, owner, ax, ay, ...rest }) => ({ ...rest, sheet: sheets[id] }));
    store.scenes = store.scenes.filter((s) => s.name !== name);
    store.scenes.push({ name, bg: { ...bg }, walls, tokens: saved });
    sceneName.value = "";
    keep("« " + name + " » enregistrée.");
  });
  // Deux clics pour les actions qui écrasent ou suppriment.
  const sure = (text, parent, action) => {
    const node = button(text, parent, () => {
      if (node.dataset.sure) return action();
      node.dataset.sure = "1";
      node.textContent = "Confirmer ?";
      setTimeout(() => { delete node.dataset.sure; node.textContent = text; }, 3000);
    });
    return node;
  };
  function drawLibrary() {
    sceneList.replaceChildren();
    store.scenes.forEach((scene) => {
      const card = make("div", { className: "jdr-card" }, sceneList);
      make("span", { textContent: scene.name }, card);
      const row = make("div", { className: "jdr-row" }, card);
      sure("Appeler", row, () => send({ t: "load", bg: scene.bg, walls: scene.walls, tokens: scene.tokens }));
      sure("Supprimer", row, () => { store.scenes = store.scenes.filter((s) => s !== scene); keep("Scène supprimée."); });
    });
    assetList.replaceChildren();
    drawSounds();
    store.assets.forEach((asset) => {
      const card = make("div", { className: "jdr-card" }, assetList);
      const title = make("span", { className: "jdr-asset" }, card);
      make("img", { src: asset.img, alt: "" }, title);
      title.append(asset.name);
      const row = make("div", { className: "jdr-row" }, card);
      button("Placer", row, () => send({ t: "add", name: asset.name, img: asset.img }));
      button("Placer caché", row, () => send({ t: "add", name: asset.name, img: asset.img, hidden: true }));
      sure("Supprimer", row, () => { store.assets = store.assets.filter((a) => a !== asset); keep("Image supprimée."); });
    });
  }
  const assetInput = make("input", { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: true, hidden: true }, library);
  button("Ajouter des images", library, () => assetInput.click());
  assetInput.addEventListener("change", async () => {
    await ready;
    for (const chosen of Array.from(assetInput.files || [])) {
      try {
        const image = await createImageBitmap(chosen);
        const scale = Math.min(1, 128 / Math.max(image.width, image.height));
        const canvas = make("canvas", { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) });
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        store.assets.push({ name: chosen.name.replace(/\.\w+$/, "").slice(0, 24) || "Image", img: canvas.toDataURL("image/webp", 0.85) });
      } catch (error) { console.error(error); libraryStatus.textContent = "Image illisible : " + chosen.name; }
    }
    assetInput.value = "";
    keep("Images ajoutées à la réserve.");
  });
  // Fichier de sauvegarde : la réserve est liée à l'adresse du site, le fichier permet de la transporter.
  button("Exporter la réserve", library, async () => {
    await ready;
    const url = URL.createObjectURL(new Blob([JSON.stringify(store)], { type: "application/json" }));
    make("a", { href: url, download: "reserve-jdr.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const importInput = make("input", { type: "file", accept: ".json,application/json", hidden: true }, library);
  button("Importer", library, () => importInput.click());
  importInput.addEventListener("change", async () => {
    const chosen = importInput.files && importInput.files[0];
    importInput.value = "";
    if (!chosen) return;
    await ready;
    try {
      const data = JSON.parse(await chosen.text());
      const scenes = data.scenes.filter((s) => s && typeof s.name === "string" && Array.isArray(s.tokens));
      const assets = data.assets.filter((a) => a && typeof a.name === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(a.img));
      store.scenes = [...store.scenes.filter((s) => !scenes.some((n) => n.name === s.name)), ...scenes];
      const sounds = (data.sounds || []).filter((a) => a && typeof a.name === "string" && /^data:audio\//.test(a.data));
      store.sounds = [...store.sounds.filter((a) => !sounds.some((n) => n.name === a.name)), ...sounds];
      store.assets = [...store.assets.filter((a) => !assets.some((n) => n.img === a.img)), ...assets];
      keep("Réserve importée.");
    } catch (error) { console.error(error); libraryStatus.textContent = "Fichier de réserve illisible."; }
  });

  // Carte réduite à 1600 px au plus avant l'envoi, comme le fond de la scène.
  file.addEventListener("change", () => {
    const chosen = file.files && file.files[0];
    file.value = "";
    if (!chosen) return;
    const url = URL.createObjectURL(chosen);
    const picture = new Image();
    picture.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(picture.naturalWidth, picture.naturalHeight));
      const canvas = make("canvas", { width: Math.max(1, Math.round(picture.naturalWidth * scale)), height: Math.max(1, Math.round(picture.naturalHeight * scale)) });
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const data = canvas.toDataURL("image/jpeg", 0.8);
      if (data.length > 900000) return setMediaStatus("Carte trop lourde : choisis une image plus petite.");
      send({ t: "bg", image: data });
    };
    picture.onerror = () => { URL.revokeObjectURL(url); setMediaStatus("Carte illisible."); };
    picture.src = url;
  });

  const mine = (token) => token.owner === localPeerId;
  const canMove = (token) => isRoomCreator() || (mine(token) && !token.locked && token.canMove);
  const canRotate = (token) => isRoomCreator() || (mine(token) && !token.locked && token.canRotate);
  const turn = (token, delta) => {
    if (!canRotate(token)) return;
    token.angle = (token.angle + delta + 360) % 360;
    send({ t: "turn", id: token.id, angle: token.angle });
    place(token);
  };

  // Plateau 16:9 de taille fixe ; le zoom et le déplacement de la vue restent propres à chacun.
  function view() {
    // La fenêtre couvre la zone des partages : le micro et le chat restent accessibles à côté.
    const main = document.querySelector(".call-main")?.getBoundingClientRect();
    const fit = main && main.width > 500 && window.innerWidth > 700;
    Object.assign(panel.style, fit
      ? { left: main.left + "px", top: main.top + "px", width: main.width + "px", height: main.height + "px", right: "auto", bottom: "auto" }
      : { left: "", top: "", width: "", height: "", right: "", bottom: "" });
    const z = (Math.min(area.clientWidth / 1600, area.clientHeight / 900) || 1) * zoom;
    board.style.transform = `translate(${(area.clientWidth - 1600 * z) / 2 + pan.x}px, ${(area.clientHeight - 900 * z) / 2 + pan.y}px) scale(${z})`;
  }
  const nodes = new Map();
  function place(token) {
    const node = nodes.get(token.id);
    if (!node) return;
    node.root.style.left = token.x * 1600 + "px";
    node.root.style.top = token.y * 900 + "px";
    node.arrow.style.transform = `rotate(${token.angle}deg)`;
    // Cercle de portée : visible par le MJ et par le joueur du personnage.
    node.reach.hidden = !token.range || !(isRoomCreator() || mine(token));
    Object.assign(node.reach.style, { left: token.ax * 1600 + "px", top: token.ay * 900 + "px", width: token.range * 160 + "px", height: token.range * 160 + "px" });
  }
  function tokenNode(id) {
    const reach = make("div", { className: "jdr-reach" }, board);
    const root = make("div", { className: "jdr-token", tabIndex: 0 }, board);
    const arrow = make("span", { className: "jdr-arrow" }, root);
    const initial = make("span", { className: "jdr-initial" }, root);
    const label = make("span", { className: "jdr-name" }, root);
    root.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      select(id);
      root.focus();
      if (!canMove(tokens.get(id))) return;
      dragging = id;
      root.setPointerCapture(event.pointerId);
    });
    let sent = 0;
    const follow = (event, last) => {
      const token = tokens.get(id);
      if (dragging !== id || !token) return;
      const rect = board.getBoundingClientRect();
      let x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      let y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      if (isRoomCreator()) { token.ax = x; token.ay = y; }
      else if (token.range) {
        const dx = (x - token.ax) * 1600, dy = (y - token.ay) * 900, far = Math.hypot(dx, dy), max = token.range * 80;
        if (far > max) { x = token.ax + (dx * max) / far / 1600; y = token.ay + (dy * max) / far / 900; }
      }
      if (!isRoomCreator() && JdrVision.crosses({ x: token.x * 1600, y: token.y * 900 }, { x: x * 1600, y: y * 900 }, walls)) return;
      token.x = x;
      token.y = y;
      place(token);
      fog();
      if (last || Date.now() - sent > 33) { sent = Date.now(); send({ t: "move", id, x: token.x, y: token.y }); }
    };
    root.addEventListener("pointermove", (event) => follow(event, false));
    root.addEventListener("pointerup", (event) => { follow(event, true); dragging = ""; });
    root.addEventListener("pointercancel", () => { dragging = ""; });
    root.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (key !== "a" && key !== "e") return;
      event.preventDefault();
      turn(tokens.get(id), key === "a" ? -15 : 15);
    });
    return { root, arrow, initial, label, reach };
  }
  function select(id) {
    selected = id;
    nodes.forEach((node, key) => node.root.classList.toggle("selected", key === id));
  }
  function drawBoard() {
    nodes.forEach((node, id) => { if (!tokens.has(id)) { node.root.remove(); node.reach.remove(); nodes.delete(id); } });
    tokens.forEach((token) => {
      if (!nodes.has(token.id)) nodes.set(token.id, tokenNode(token.id));
      const node = nodes.get(token.id);
      node.initial.textContent = token.name.slice(0, 1).toUpperCase();
      node.label.textContent = (token.locked ? "🔒 " : "") + token.name;
      node.root.classList.toggle("mine", mine(token));
      node.root.classList.toggle("movable", canMove(token));
      node.root.classList.toggle("concealed", Boolean(token.hidden));
      node.root.style.backgroundImage = token.img ? `url("${token.img}")` : "";
      node.initial.hidden = Boolean(token.img);
      if (dragging !== token.id) place(token);
    });
    board.style.backgroundColor = bg.color || "#1d2b1f";
    board.style.backgroundImage = bg.image ? `url("${bg.image}")` : "";
  }
  function drawSide() {
    const mj = isRoomCreator();
    list.replaceChildren();
    tokens.forEach((token) => {
      const card = make("div", { className: "jdr-card" }, list);
      make("strong", { textContent: token.name }, card);
      if (mj) {
        const owner = make("select", {}, card);
        owner.setAttribute("aria-label", "Joueur de " + token.name);
        make("option", { value: "", textContent: token.ownerName && !token.owner ? token.ownerName + " (absent)" : "Aucun joueur" }, owner);
        players.forEach((p) => make("option", { value: p.id, textContent: p.name }, owner));
        owner.value = token.owner;
        owner.addEventListener("change", () => send({ t: "set", id: token.id, owner: owner.value }));
        [["hidden", "Caché aux joueurs"], ["locked", "Verrouillé"], ["canMove", "Peut se déplacer"], ["canRotate", "Peut s'orienter"]].forEach(([field, text]) => {
          const label = make("label", {}, card);
          const box = make("input", { type: "checkbox", checked: token[field] }, label);
          label.append(" " + text);
          box.addEventListener("change", () => send({ t: "set", id: token.id, [field]: box.checked }));
        });
        const limit = make("label", {}, card);
        limit.append("Portée (cases) ");
        const range = make("input", { type: "number", min: 0, max: 20, step: 1, value: token.range, title: "0 = sans limite" }, limit);
        range.addEventListener("change", () => send({ t: "set", id: token.id, range: Math.max(0, Math.min(20, Math.round(Number(range.value) || 0))) }));
      } else {
        make("span", { textContent: token.ownerName || "Aucun joueur" }, card);
        if (token.range) make("span", { textContent: `Portée : ${token.range} cases par tour` }, card);
        if (mine(token)) make("span", { textContent: token.locked ? "Verrouillé par le MJ" : [token.canMove && "déplacement", token.canRotate && "orientation"].filter(Boolean).join(" et ") || "Bloqué par le MJ" }, card);
      }
      const row = make("div", { className: "jdr-row" }, card);
      if (canRotate(token)) {
        button("⟲", row, () => turn(token, -15)).title = "Tourner à gauche (A)";
        button("⟳", row, () => turn(token, 15)).title = "Tourner à droite (E)";
      }
      if (mj) button("Supprimer", row, () => send({ t: "del", id: token.id }));
    });
  }
  function render() {
    const inRoom = Boolean(joinedRoomCode), mj = inRoom && isRoomCreator();
    opener.hidden = !inRoom || !(mj || on) || (on && !hidden); // ouvert : le bouton « Fermer » suffit
    panel.hidden = !inRoom || !on || hidden;
    document.body.classList.toggle("jdr-visible", !panel.hidden);
    role.textContent = mj ? "Tu es le MJ" : "Joueur";
    [color, mapButton, clearButton, turnButton, curtainButton, stopButton, form, library].forEach((node) => { node.hidden = !mj; });
    curtainButton.textContent = curtain ? "Lever le rideau" : "Rideau";
    curtainButton.setAttribute("aria-pressed", String(curtain));
    notice.hidden = !curtain || mj;
    drawBoard();
    drawSide();
    view();
  }

  // V36.34 : murs, portes et brouillard. Le MJ clique pour tracer ; clic droit ou Échap termine.
  let walls = [], vision = false, tool = "", from = null;
  const canvas = make("canvas", { width: 1600, height: 900, className: "jdr-fog" });
  board.prepend(canvas);
  const ctx = canvas.getContext("2d");
  const line = (w, color, width) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
  };
  const door = (w) => line(w, w.open ? "#4fc47a" : "#e8a33d", 10);
  function fog() {
    ctx.clearRect(0, 0, 1600, 900);
    if (isRoomCreator()) {
      walls.forEach((w) => (w.door ? door(w) : line(w, "#e0605a", 5)));
      if (from) { ctx.fillStyle = "#fff"; ctx.fillRect(from.x - 7, from.y - 7, 14, 14); }
      return;
    }
    const doors = () => walls.filter((w) => w.door).forEach(door);
    if (!vision) return doors();
    const sight = new Path2D();
    tokens.forEach((t) => {
      if (!mine(t)) return;
      JdrVision.polygon({ x: t.x * 1600, y: t.y * 900 }, walls).forEach((p, i) => sight[i ? "lineTo" : "moveTo"](p.x, p.y));
      sight.closePath();
    });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 1600, 900);
    ctx.save(); ctx.globalCompositeOperation = "destination-out"; ctx.fill(sight); ctx.restore();
    ctx.save(); ctx.clip(sight); doors(); ctx.restore();
  }
  const tools = [];
  const pick = (name) => { tool = tool === name ? "" : name; from = null; tools.forEach(([n, b]) => b.setAttribute("aria-pressed", n === tool)); fog(); };
  const visionButton = button("Vision", bar, () => send({ t: "vision", on: !vision }));
  visionButton.title = "Chaque joueur ne voit que ce que son personnage a en ligne de vue";
  for (const [name, label] of [["wall", "Tracer un mur"], ["door", "Poser une porte"], ["erase", "Gommer"]]) tools.push([name, button(label, bar, () => pick(name))]);
  const sendWalls = () => { send({ t: "walls", walls }); fog(); };
  const distance = (p, w) => {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, k = Math.max(0, Math.min(1, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - w.x1 - k * dx, p.y - w.y1 - k * dy);
  };
  area.addEventListener("pointerdown", (event) => {
    if (!isRoomCreator() || event.button !== 0 || event.target.closest(".jdr-token")) return;
    const r = board.getBoundingClientRect();
    let p = { x: (event.clientX - r.left) * 1600 / r.width, y: (event.clientY - r.top) * 900 / r.height };
    if (p.x < 0 || p.y < 0 || p.x > 1600 || p.y > 900) return;
    const near = walls.filter((w) => distance(p, w) < 18 && (tool || w.door)).sort((a, b) => distance(p, a) - distance(p, b))[0];
    if (!tool && !near) return;
    event.stopImmediatePropagation(); event.preventDefault();
    if (!tool) { near.open = !near.open; return sendWalls(); }
    if (tool === "erase") { if (near) { walls = walls.filter((w) => w !== near); sendWalls(); } return; }
    // Aimantation sur une extrémité existante, pour fermer les pièces sans fente.
    for (const w of walls) for (const end of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) if (Math.hypot(end.x - p.x, end.y - p.y) < 16) p = end;
    if (!from) { from = p; return fog(); }
    walls = [...walls, { x1: from.x, y1: from.y, x2: p.x, y2: p.y, door: tool === "door", open: false }];
    from = tool === "wall" ? p : null;
    sendWalls();
  }, true);
  const stopLine = () => { from = null; fog(); };
  area.addEventListener("contextmenu", (event) => { if (tool) { event.preventDefault(); stopLine(); } });
  window.addEventListener("keydown", (event) => { if (event.key === "Escape" && from) stopLine(); });

  // V36.35 : dés, ping et banque de sons.
  const table = make("div", { className: "jdr-dice" });
  side.prepend(table);
  const diceRow = make("div", { className: "jdr-add" }, table);
  const choose = (label, options) => {
    const select = make("select", {}, diceRow);
    select.setAttribute("aria-label", label);
    options.forEach(([value, text]) => make("option", { value, textContent: text }, select));
    return select;
  };
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const count = choose("Nombre de dés", range(1, 10).map((n) => [n, n + " ×"]));
  const faces = choose("Type de dé", [4, 6, 8, 10, 12, 20, 100].map((n) => [n, "d" + n]));
  faces.value = "20";
  const bonus = choose("Bonus", range(-10, 10).map((n) => [n, n < 0 ? String(n) : "+" + n]));
  bonus.value = "0";
  const roll = (secret) => send({ t: "roll", dice: `${count.value}d${faces.value}${Number(bonus.value) ? (bonus.value > 0 ? "+" : "") + bonus.value : ""}`, secret });
  button("Lancer", diceRow, () => roll(false));
  const secretButton = button("En secret", diceRow, () => roll(true));
  const journal = make("div", { className: "jdr-journal" }, table);
  journal.setAttribute("role", "log");
  const volume = make("input", { type: "range", min: 0, max: 1, step: 0.05, value: 0.7 }, make("label", { textContent: "Volume des sons " }, table));

  let ambience = null, ambienceId = 0;
  const effects = new Set();
  const stopSounds = () => { ambience?.pause(); ambience = null; ambienceId = 0; effects.forEach((a) => a.pause()); effects.clear(); showVideo("ambience"); showVideo("effect"); };
  volume.addEventListener("input", () => [ambience, ...effects].forEach((a) => { if (a) a.volume = Number(volume.value); }));
  function playSound(message) {
    if (!message.data) return stopSounds();
    if (message.loop && message.id === ambienceId) return;
    const audio = new Audio(message.data);
    audio.volume = Number(volume.value);
    audio.loop = message.loop;
    if (message.loop) { ambience?.pause(); ambience = audio; ambienceId = message.id; }
    else { effects.add(audio); audio.addEventListener("ended", () => effects.delete(audio)); }
    // Lecture refusée par le navigateur : elle repart au prochain clic.
    audio.play().catch(() => window.addEventListener("pointerdown", () => audio.play().catch(() => {}), { once: true }));
  }
  const soundFile = make("input", { type: "file", accept: "audio/*", hidden: true }, library);
  button("Ajouter un son", library, () => soundFile.click());
  button("Couper les sons", library, () => send({ t: "sound" }));
  soundFile.addEventListener("change", () => {
    const chosen = soundFile.files[0];
    soundFile.value = "";
    if (!chosen) return;
    if (chosen.size > 1400000) { libraryStatus.textContent = "Son trop lourd : 1,4 Mo au maximum."; return; }
    const reader = new FileReader();
    reader.onload = async () => {
      await ready;
      const name = chosen.name.replace(/\.\w+$/, "").slice(0, 24) || "Son";
      store.sounds = [...store.sounds.filter((a) => a.name !== name), { name, data: reader.result }];
      keep("Son ajouté.");
    };
    reader.readAsDataURL(chosen);
  });
  function drawSounds() {
    soundList.replaceChildren();
    store.sounds.forEach((sound) => {
      const card = make("div", { className: "jdr-card" }, soundList);
      make("span", { textContent: sound.name }, card);
      const row = make("div", { className: "jdr-row" }, card);
      button("Jouer", row, () => send({ t: "sound", data: sound.data }));
      button("En boucle", row, () => send({ t: "sound", data: sound.data, loop: true }));
      sure("Supprimer", row, () => { store.sounds = store.sounds.filter((a) => a !== sound); keep("Son supprimé."); });
    });
  }

  // Deux lecteurs YouTube synchronisés : l'ambiance tourne en boucle, le bruitage joue une fois.
  const screens = make("div", {});
  side.prepend(screens);
  const players2 = {};
  function showVideo(slot, video = "", id = 0) {
    const old = players2[slot];
    if (old && video && old.id === id) return;
    old?.box.remove();
    delete players2[slot];
    if (!video) return;
    const box = make("div", {}, screens);
    make("span", { textContent: slot === "ambience" ? "Ambiance" : "Bruitage" }, box);
    const frame = make("iframe", { className: "jdr-video", allow: "autoplay; encrypted-media", referrerPolicy: "strict-origin-when-cross-origin", title: slot === "ambience" ? "Ambiance" : "Bruitage" }, box);
    const setVolume = () => frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [Math.round(volume.value * 100)] }), "*");
    frame.addEventListener("load", () => setTimeout(setVolume, 1000));
    volume.addEventListener("input", setVolume);
    const loop = slot === "ambience" ? `&loop=1&playlist=${video}` : "";
    frame.src = `https://www.youtube-nocookie.com/embed/${video}?autoplay=1&enablejsapi=1${loop}`;
    players2[slot] = { box, id };
  }
  const link = make("input", { type: "url", placeholder: "Lien YouTube" }, library);
  link.setAttribute("aria-label", "Lien YouTube");
  const linkRow = make("div", { className: "jdr-row" }, library);
  const playLink = (slot) => {
    const video = link.value.match(/(?:youtu\.be\/|[?&]v=|shorts\/|live\/|embed\/)([\w-]{11})/)?.[1];
    if (!video) { libraryStatus.textContent = "Colle un lien YouTube valide."; return; }
    send({ t: "video", slot, video });
  };
  for (const [slot, label] of [["ambience", "ambiance"], ["effect", "bruitage"]]) {
    button("Jouer en " + label, linkRow, () => playLink(slot));
    button("Arrêter " + label, linkRow, () => send({ t: "video", slot }));
  }

  // Fiches : le MJ les voit toutes, un joueur seulement la sienne.
  let sheets = {};
  const opened = new Set();
  const sheetBox = make("div", {}, side);
  list.after(sheetBox);
  function drawSheets() {
    drawBars();
    if (sheetBox.contains(document.activeElement) && document.activeElement.matches("input, textarea")) return;
    sheetBox.replaceChildren();
    for (const [id, sheet] of Object.entries(sheets)) {
      const fold = make("details", { className: "jdr-card", open: opened.has(id) }, sheetBox);
      fold.addEventListener("toggle", () => (fold.open ? opened.add(id) : opened.delete(id)));
      make("summary", { textContent: `Fiche de ${tokens.get(id)?.name || "?"} : ${sheet.hp}/${sheet.max} PV` }, fold);
      for (const [key, label] of [["hp", "Points de vie"], ["max", "Vie maximale"], ["spells", "Sorts"], ["pet", "Familier"]]) {
        const number = key === "hp" || key === "max";
        const field = make(number ? "input" : "textarea", number ? { type: "number" } : { rows: 3, maxLength: 1000 }, make("label", { textContent: label }, fold));
        field.value = sheet[key];
        field.addEventListener("change", () => {
          sheet[key] = number ? Math.round(Number(field.value) || 0) : field.value;
          send({ t: "sheet", id, sheet });
        });
      }
      const update = () => { send({ t: "sheet", id, sheet }); drawSheets(); };
      make("strong", { textContent: "Inventaire" }, fold);
      sheet.items.forEach((item, index) => {
        const row = make("div", { className: "jdr-row" }, fold);
        make("span", { textContent: `${item.name} × ${item.qty}` }, row);
        button("−", row, () => { if (--item.qty < 1) sheet.items.splice(index, 1); update(); }).title = "Retirer un";
        button("+", row, () => { item.qty++; update(); }).title = "Ajouter un";
        const give = make("select", {}, row);
        give.setAttribute("aria-label", "Donner " + item.name);
        make("option", { value: "", textContent: "Donner à…" }, give);
        tokens.forEach((t) => { if (t.id !== id) make("option", { value: t.id, textContent: t.name }, give); });
        give.addEventListener("change", () => { give.blur(); send({ t: "give", id, index, to: give.value }); });
      });
      const object = make("input", { type: "text", maxLength: 60, placeholder: "Nouvel objet, puis Entrée" }, fold);
      object.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || !object.value.trim()) return;
        sheet.items.push({ name: object.value.trim(), qty: 1 });
        object.blur();
        update();
      });
    }
  }
  // Barres de vie (MJ : toutes ; joueur : la sienne) et ordre d'initiative.
  function drawBars() {
    nodes.forEach((node, id) => {
      const sheet = sheets[id];
      node.bar = node.bar || make("meter", { className: "jdr-hp", min: 0 }, node.root);
      node.bar.hidden = !sheet;
      if (!sheet) return;
      Object.assign(node.bar, { max: sheet.max, low: sheet.max * 0.3, high: sheet.max * 0.6, optimum: sheet.max, value: sheet.hp });
      node.bar.title = `${sheet.hp}/${sheet.max} PV`;
    });
  }
  const fight = make("div", {}, side);
  list.before(fight);
  const fightList = make("ol", { className: "jdr-order" }, fight);
  const fightRow = make("div", { className: "jdr-row" }, fight);
  const fightButtons = [["roll", "Lancer l'initiative"], ["next", "Tour suivant"], ["stop", "Fin du combat"]]
    .map(([action, label]) => button(label, fightRow, () => send({ t: "init", action })));
  function drawOrder(order) {
    fightList.replaceChildren();
    order.forEach((o) => {
      const line = make("li", { textContent: `${o.name} (${o.score})` }, fightList);
      if (o.current) line.setAttribute("aria-current", "step");
    });
    fightButtons.forEach((b, i) => { b.hidden = !isRoomCreator() || (i > 0 && !order.length); });
  }
  sheetBox.addEventListener("focusout", () => setTimeout(drawSheets));

  area.addEventListener("pointerdown", (event) => {
    if (!event.shiftKey || event.button !== 0) return;
    const r = board.getBoundingClientRect(), x = (event.clientX - r.left) / r.width, y = (event.clientY - r.top) / r.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    event.stopImmediatePropagation(); event.preventDefault();
    send({ t: "ping", x, y });
  }, true);
  socket.on("jdr", (message) => {
    if (message?.t === "sound") playSound(message);
    if (message?.t === "video") showVideo(message.slot, message.video, message.id);
    if (message?.t === "sheets") { sheets = message.sheets; drawSheets(); }
    if (message?.t === "state") { secretButton.hidden = !isRoomCreator(); if (!message.on) stopSounds(); drawOrder(message.order); setTimeout(drawSheets); }
    if (message?.t === "ping") {
      const mark = make("div", { className: "jdr-ping", textContent: message.name }, board);
      Object.assign(mark.style, { left: message.x * 1600 + "px", top: message.y * 900 + "px" });
      setTimeout(() => mark.remove(), 2500);
    }
    if (message?.t === "roll") {
      const detail = message.rolls.length > 1 ? ` (${message.rolls.join(", ")})` : "";
      journal.prepend(make("p", { textContent: `${message.name}${message.secret ? " (secret)" : ""} : ${message.dice} = ${message.total}${detail}` }));
      while (journal.children.length > 30) journal.lastChild.remove();
    }
  });
  setInterval(() => { if (!joinedRoomCode) { stopSounds(); journal.replaceChildren(); } }, 1000);

  socket.on("jdr", (message) => {
    if (!message) return;
    if (message.t === "token") {
      const token = message.token;
      if (!tokens.has(token.id)) return;
      tokens.set(token.id, token);
      if (dragging !== token.id) place(token);
      fog();
      return;
    }
    if (message.t !== "state") return;
    if (message.on && !on) hidden = false;
    on = message.on;
    curtain = message.curtain;
    players = message.players;
    walls = message.walls;
    vision = message.vision;
    tokens = new Map(message.tokens.map((t) => [t.id, t]));
    if (message.bg) bg = message.bg;
    render();
    visionButton.hidden = !isRoomCreator();
    visionButton.textContent = vision ? "Vision activée" : "Activer la vision";
    tools.forEach(([, b]) => { b.hidden = !isRoomCreator(); });
    fog();
  });

  area.addEventListener("wheel", (event) => {
    event.preventDefault();
    const next = Math.max(0.3, Math.min(4, zoom * (event.deltaY > 0 ? 1 / 1.1 : 1.1))), k = next / zoom;
    const r = area.getBoundingClientRect(), dx = event.clientX - r.left - r.width / 2, dy = event.clientY - r.top - r.height / 2;
    pan = { x: dx - (dx - pan.x) * k, y: dy - (dy - pan.y) * k };
    zoom = next;
    view();
  }, { passive: false });
  // Vue : clic gauche sur le fond ou clic milieu.
  area.addEventListener("pointerdown", (event) => {
    if (event.button > 1) return;
    event.preventDefault();
    const start = { x: event.clientX - pan.x, y: event.clientY - pan.y };
    const move = (e) => { pan = { x: e.clientX - start.x, y: e.clientY - start.y }; view(); };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  });
  window.addEventListener("resize", view);
  const main = document.querySelector(".call-main");
  if (main && typeof ResizeObserver === "function") new ResizeObserver(() => view()).observe(main);

  // Entrée, sortie, reconnexion, arrivées et changement de MJ : on redemande l'état.
  setInterval(() => {
    const key = joinedRoomCode && socket.connected ? [joinedRoomCode, socket.id, isRoomCreator(), peers.size].join("|") : "";
    if (key === synced) return;
    synced = key;
    if (!key) { on = false; curtain = false; tokens = new Map(); bg = { color: "", image: "" }; return render(); }
    render();
    send({ t: "sync" });
  }, 700);
  render();
})();
