(function (global) {
  "use strict";

  // Menu unique des raccourcis clavier (session 25) : actions de l'appel (micro, son, caméra…), presets d'avatar,
  // dossiers et avatars temporaires dans UNE liste, avec saisie par capture de touches et détection des doublons.
  // La logique pure (stockage, entrées, conflits) est testable sans navigateur.
  const ACTIONS_KEY = "webrtc-call-action-shortcuts-v1";

  function sc() { return global.AvatarShortcuts; }
  function norm(value) { return sc() ? sc().normalize(value) : String(value || "").trim(); }

  function readActions(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(ACTIONS_KEY) || "{}");
      const map = {};
      if (parsed && typeof parsed === "object") {
        Object.keys(parsed).forEach((id) => { const combo = norm(parsed[id]); if (combo) map[id] = combo; });
      }
      return map;
    } catch (error) { return {}; }
  }

  function writeActions(storage, map) {
    try { storage.setItem(ACTIONS_KEY, JSON.stringify(map || {})); return true; } catch (error) { return false; }
  }

  // Entrées affichées : { key, category, label, combo, kind, id, editable }.
  function buildEntries(sources) {
    const s = sources || {};
    const entries = [];
    (s.actions || []).forEach((action) => {
      entries.push({ key: `action:${action.id}`, category: "Actions de l'appel", label: action.label, combo: norm((s.actionMap || {})[action.id]), kind: "action", id: action.id, editable: true });
    });
    (s.folders || []).forEach((folder) => {
      entries.push({ key: `folder:${folder.id}`, category: "Dossiers d'avatars", label: folder.name, combo: norm(folder.shortcut), kind: "folder", id: folder.id, editable: false });
    });
    (s.presets || []).forEach((preset) => {
      entries.push({ key: `preset:${preset.id}`, category: "Presets d'avatar", label: preset.name, combo: norm(preset.shortcut), kind: "preset", id: preset.id, editable: true });
    });
    const names = new Map((s.presets || []).map((preset) => [preset.id, preset.name]));
    Object.keys(s.temps || {}).forEach((presetId) => {
      if (!names.has(presetId)) return;
      entries.push({ key: `temp:${presetId}`, category: "Avatars temporaires", label: names.get(presetId), combo: norm(s.temps[presetId].combo), kind: "temp", id: presetId, editable: true });
    });
    return entries;
  }

  // combo -> clés des entrées qui l'utilisent à plusieurs. Un raccourci de preset et un raccourci d'action
  // se gênent toujours ; deux presets de dossiers différents ne se gênent pas (portées gérées par AvatarFolders).
  function findConflicts(entries) {
    const byCombo = new Map();
    (entries || []).forEach((entry) => {
      if (!entry.combo) return;
      if (!byCombo.has(entry.combo)) byCombo.set(entry.combo, []);
      byCombo.get(entry.combo).push(entry.key);
    });
    const out = new Map();
    byCombo.forEach((keys, combo) => { if (keys.length > 1) out.set(combo, keys); });
    return out;
  }

  // Action liée à la combinaison, ou null.
  function findActionByCombo(actionMap, combo) {
    const wanted = norm(combo);
    if (!wanted) return null;
    const id = Object.keys(actionMap || {}).find((key) => norm(actionMap[key]) === wanted);
    return id || null;
  }

  const api = { ACTIONS_KEY, readActions, writeActions, buildEntries, findConflicts, findActionByCombo };

  // ---------- interface (navigateur uniquement) ----------
  let deps = null;
  let capturing = null;

  function currentEntries() {
    return buildEntries({
      actions: deps.actions,
      actionMap: readActions(deps.storage),
      presets: deps.getPresets(),
      folders: deps.getFolders(),
      temps: deps.getTemps(),
    });
  }

  async function assign(entry, combo) {
    if (combo) {
      const check = sc().validate(combo);
      if (!check.ok) { deps.notify(check.reason); return false; }
      combo = check.combo;
      const clash = currentEntries().find((other) => other.key !== entry.key && other.combo === combo);
      if (clash) { deps.notify(`« ${combo} » est déjà utilisé par : ${clash.label}.`); return false; }
    }
    if (entry.kind === "action") {
      const map = readActions(deps.storage);
      if (combo) map[entry.id] = combo; else delete map[entry.id];
      writeActions(deps.storage, map);
    } else if (entry.kind === "preset") {
      await deps.setPresetShortcut(entry.id, combo);
    } else if (entry.kind === "temp") {
      await deps.setTempShortcut(entry.id, combo);
    }
    return true;
  }

  function render() {
    const list = document.getElementById("shortcuts-list");
    if (!list || !deps) return;
    list.replaceChildren();
    const entries = currentEntries();
    const conflicts = findConflicts(entries);
    let category = "";
    entries.forEach((entry) => {
      if (entry.category !== category) {
        category = entry.category;
        const title = document.createElement("h3");
        title.textContent = category;
        list.appendChild(title);
      }
      const row = document.createElement("div");
      row.className = "shortcuts-row";
      const name = document.createElement("span");
      name.className = "shortcuts-name";
      name.textContent = entry.label;
      const combo = document.createElement("kbd");
      combo.className = "shortcuts-combo" + (conflicts.has(entry.combo) ? " conflict" : "");
      combo.textContent = capturing === entry.key ? "Appuie sur une touche…" : (entry.combo || "—");
      row.append(name, combo);
      if (entry.editable) {
        const set = document.createElement("button");
        set.type = "button";
        set.className = "btn btn-secondary";
        set.textContent = capturing === entry.key ? "Annuler" : "Définir";
        set.addEventListener("click", () => { capturing = capturing === entry.key ? null : entry.key; render(); });
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "btn btn-secondary";
        clear.textContent = "Effacer";
        clear.disabled = !entry.combo;
        clear.addEventListener("click", async () => { capturing = null; await assign(entry, ""); render(); });
        row.append(set, clear);
      } else {
        const note = document.createElement("span");
        note.className = "shortcuts-note";
        note.textContent = "à modifier dans la fenêtre des presets";
        row.append(note);
      }
      list.appendChild(row);
    });
  }

  function open() { const modal = document.getElementById("shortcuts-modal"); if (modal) { modal.classList.remove("hidden"); capturing = null; render(); } }
  function close() { const modal = document.getElementById("shortcuts-modal"); if (modal) modal.classList.add("hidden"); capturing = null; }
  function isOpen() { const modal = document.getElementById("shortcuts-modal"); return Boolean(modal && !modal.classList.contains("hidden")); }

  // deps : { storage, actions:[{id,label,run}], getPresets, getFolders, getTemps, setPresetShortcut, setTempShortcut, notify }
  function init(options) {
    deps = options;
    const openButton = document.getElementById("open-shortcuts-menu");
    if (openButton) openButton.addEventListener("click", open);
    const quickButton = document.getElementById("open-shortcuts-quick"); // V34.8 : bouton visible dans la salle
    if (quickButton) quickButton.addEventListener("click", open);
    const closeButton = document.getElementById("shortcuts-close");
    if (closeButton) closeButton.addEventListener("click", close);
    const modal = document.getElementById("shortcuts-modal");
    if (modal) modal.addEventListener("mousedown", (event) => { if (event.target === modal) close(); });
    // Capture : avant tous les autres écouteurs clavier, pour ne pas déclencher une action pendant la saisie.
    document.addEventListener("keydown", async (event) => {
      if (!isOpen()) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (capturing) { capturing = null; render(); } else close(); return; }
      if (!capturing) return;
      const combo = sc().comboFromEvent(event);
      if (!combo) return; // modificateur seul : on attend la touche principale
      event.preventDefault();
      event.stopPropagation();
      const entry = currentEntries().find((item) => item.key === capturing);
      capturing = null;
      if (entry) await assign(entry, combo);
      render();
    }, true);
  }

  // Déclenche l'action liée à la combinaison ; renvoie true si une action a été exécutée.
  function dispatch(combo) {
    if (!deps || isOpen()) return false;
    const id = findActionByCombo(readActions(deps.storage), combo);
    const action = id && deps.actions.find((item) => item.id === id);
    if (!action) return false;
    action.run();
    return true;
  }

  api.init = init;
  api.open = open;
  api.close = close;
  api.dispatch = dispatch;
  api.refresh = () => { if (isOpen()) render(); };
  global.ShortcutsMenu = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
