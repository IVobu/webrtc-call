(function () {
  "use strict";

  // Fenêtre dédiée aux presets d'avatars (lot A5). Elle partage IndexedDB/OPFS avec
  // l'appel (même origine) et le prévient par BroadcastChannel à chaque changement.
  const CHANNEL_NAME = "webrtc-call-avatar-presets";
  const PREFERENCES_KEY = "webrtc-call-avatar-preferences-v1";
  const ACTIVE_KEY = "webrtc-call-avatar-active-preset-v1";
  // Nombre maximal de presets ajoutables (demande utilisateur, session 9).
  const MAX_PRESETS = 100;
  const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
  const DATA_URL_PATTERN = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

  const store = window.AvatarStore;
  const anim = window.AvatarAnim;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(CHANNEL_NAME) : null;
  const $ = (id) => document.getElementById(id);

  const statusEl = $("ap-status");
  const listEl = $("ap-list");
  const libraryView = $("ap-library-view");
  const editorView = $("ap-editor-view");
  const countEl = $("ap-count");
  const previewImage = $("ap-preview-image");
  const previewFallback = $("ap-preview-fallback");
  const nameInput = $("ap-name");
  const animateInput = $("ap-animate");
  const dimInput = $("ap-dim");
  const simulateInput = $("ap-simulate");
  const holdInput = $("ap-hold-speaking");
  const bgUndoBtn = $("ap-bg-undo");

  const animInputs = {
    amplitude: $("ap-amplitude"),
    speed: $("ap-speed"),
    randomness: $("ap-randomness"),
    spring: $("ap-spring"),
    springMs: $("ap-spring-ms"),
    dimOpacity: $("ap-dim-opacity"),
    dimGray: $("ap-dim-gray"),
    fadeIn: $("ap-fade-in"),
    fadeOut: $("ap-fade-out"),
    transMs: $("ap-trans-ms"),
    transLift: $("ap-trans-lift"),
    idleAmplitude: $("ap-idle-amplitude"),
    idleSpeed: $("ap-idle-speed"),
    idleRandomness: $("ap-idle-randomness"),
  };
  const units = {
    amplitude: "", speed: " ms", randomness: " %", spring: " %", springMs: " ms",
    dimOpacity: " %", dimGray: " %", fadeIn: " ms", fadeOut: " ms", transMs: " ms", transLift: " px",
    idleAmplitude: "", idleSpeed: " ms", idleRandomness: " %",
  };

  let presets = [];
  let selectedId = "";
  let activeId = "";
  let previewSpeaking = false;
  let previewTimer = 0;
  let bgUndo = null;
  let saveTimer = 0;

  // ===== Dossiers d'avatars (session 15) =====
  const folders = window.AvatarFolders;
  let folderState = folders ? folders.read(localStorage) : { folders: [], activeFolderId: "" };
  let dragId = "";

  function saveFolders() {
    if (!folders) return;
    folders.write(localStorage, folderState);
    notify("folders-changed");
  }

  function describeConflict(conflict, combo) {
    if (conflict.kind === "folder") return `${combo} est déjà utilisé par le dossier « ${conflict.name} ».`;
    return `${combo} est déjà utilisé par « ${conflict.name} » (${conflict.scope ? "même dossier" : "hors dossier"}).`;
  }

  // --- Raccourci temporaire (session 21) : réglages dans localStorage, lus par la fenêtre d'appel au moment de l'appui ---
  function readTempMap() {
    return window.AvatarTemp ? window.AvatarTemp.read(localStorage) : {};
  }

  function presetNameById(id) {
    const found = presets.find((preset) => preset.id === id);
    return found ? found.name : "un avatar";
  }

  // La combinaison est-elle déjà prise par un raccourci temporaire ? (utilisé aussi par les raccourcis principaux et de dossier)
  function describeTempClash(combo, exceptId) {
    if (!window.AvatarTemp) return "";
    const clash = window.AvatarTemp.findConflict(readTempMap(), combo, exceptId || "");
    return clash ? `${combo} est déjà utilisé comme raccourci temporaire de « ${presetNameById(clash.presetId)} ».` : "";
  }

  // La combinaison choisie pour un raccourci temporaire est-elle déjà prise ailleurs ?
  function describeTempConflict(combo, presetId) {
    const main = presets.find((preset) => preset.id !== presetId && preset.shortcut === combo);
    if (main) return `${combo} est déjà le raccourci principal de « ${main.name} ».`;
    const folder = folderState && Array.isArray(folderState.folders) ? folderState.folders.find((item) => item.shortcut === combo) : null;
    if (folder) return `${combo} est déjà utilisé par le dossier « ${folder.name} ».`;
    return describeTempClash(combo, presetId);
  }

  function saveTempEntry(presetId, patch) {
    if (!window.AvatarTemp) return;
    const map = readTempMap();
    const current = map[presetId] || window.AvatarTemp.normalizeEntry({});
    const next = window.AvatarTemp.setEntry(map, presetId, Object.assign({}, current, patch));
    if (!window.AvatarTemp.write(localStorage, next)) setStatus("Impossible d'enregistrer le raccourci temporaire sur cet appareil.");
  }

  function renderTempEditor(preset) {
    if (!window.AvatarTemp || !$("ap-temp-shortcut")) return;
    const entry = readTempMap()[preset.id] || window.AvatarTemp.normalizeEntry({});
    $("ap-temp-shortcut").value = entry.combo || "";
    $("ap-temp-seconds").value = String(entry.seconds);
    $("ap-temp-mode").value = entry.mode;
  }

  function bindTempShortcut() {
    if (!window.AvatarTemp || !$("ap-temp-shortcut")) return;
    const input = $("ap-temp-shortcut");
    const setButton = $("ap-temp-shortcut-set");
    let capturing = false;
    function stopCapture() {
      capturing = false;
      setButton.textContent = "Définir";
      document.removeEventListener("keydown", onKey, true);
    }
    function onKey(event) {
      if (event.key === "Escape") { event.preventDefault(); stopCapture(); return; }
      const combo = window.AvatarShortcuts.comboFromEvent(event);
      if (!combo) return;
      event.preventDefault();
      event.stopPropagation();
      const preset = selected();
      stopCapture();
      if (!preset) return;
      const check = window.AvatarShortcuts.validate(combo);
      if (!check.ok) { setStatus(check.reason); return; }
      const conflict = describeTempConflict(check.combo, preset.id);
      if (conflict) { setStatus(conflict); return; }
      saveTempEntry(preset.id, { combo: check.combo });
      renderTempEditor(preset);
      setStatus(`Raccourci temporaire ${check.combo} défini pour « ${preset.name} ».`);
    }
    setButton.addEventListener("click", () => {
      if (capturing) { stopCapture(); return; }
      capturing = true;
      setButton.textContent = "Appuie sur la combinaison… (Échap pour annuler)";
      document.addEventListener("keydown", onKey, true);
    });
    $("ap-temp-shortcut-clear").addEventListener("click", () => {
      const preset = selected();
      if (!preset) return;
      stopCapture();
      saveTempEntry(preset.id, { combo: "" });
      input.value = "";
      setStatus("Raccourci temporaire retiré.");
    });
    $("ap-temp-seconds").addEventListener("change", () => {
      const preset = selected();
      if (!preset) return;
      const seconds = window.AvatarTemp.clampSeconds($("ap-temp-seconds").value);
      $("ap-temp-seconds").value = String(seconds);
      saveTempEntry(preset.id, { seconds });
    });
    $("ap-temp-mode").addEventListener("change", () => {
      const preset = selected();
      if (preset) saveTempEntry(preset.id, { mode: $("ap-temp-mode").value });
    });
  }

  // Mémorise les raccourcis avant une opération sur les dossiers ; renvoie les avatars dont le raccourci a changé (retiré).
  function shortcutSnapshot() {
    return new Map(presets.map((preset) => [preset.id, preset.shortcut || ""]));
  }
  function changedShortcuts(before) {
    return presets.filter((preset) => (before.get(preset.id) || "") !== (preset.shortcut || "")).map((preset) => preset.id);
  }

  async function persistCleared(ids) {
    for (const id of ids) {
      const preset = presets.find((candidate) => candidate.id === id);
      if (preset) await persist(preset);
    }
  }

  async function moveToFolder(presetId, folderId) {
    if (!folders) return;
    const before = presets.find((candidate) => candidate.id === presetId);
    const hadShortcut = before ? before.shortcut : "";
    const result = folders.movePreset(folderState, presets, presetId, folderId);
    folderState = result.state;
    saveFolders();
    if (result.cleared) {
      await persistCleared([presetId]);
      setStatus(`Raccourci ${hadShortcut} retiré de « ${before.name} » : déjà utilisé là où il vient d'être rangé.`);
    } else {
      const folder = folders.getFolder(folderState, folderId);
      setStatus(folder ? `« ${before.name} » rangé dans « ${folder.name} ».` : `« ${before.name} » sorti du dossier.`);
    }
    renderList();
  }

  async function dropOnPreset(sourceId, targetId) {
    if (!folders || sourceId === targetId) return;
    const names = [sourceId, targetId].map((id) => (presets.find((preset) => preset.id === id) || {}).name || "Avatar");
    const snapshot = shortcutSnapshot();
    const result = folders.dropOnPreset(folderState, presets, sourceId, targetId, `Dossier ${folderState.folders.length + 1}`);
    if (result.error) { setStatus(result.error); return; }
    folderState = result.state;
    saveFolders();
    const touched = changedShortcuts(snapshot);
    await persistCleared(touched);
    const folder = folders.getFolder(folderState, result.folderId);
    setStatus(result.cleared.length
      ? `Dossier « ${folder.name} » : un raccourci en double a été retiré (${result.cleared.join(", ")}).`
      : `« ${names[0]} » et « ${names[1]} » sont maintenant dans le dossier « ${folder ? folder.name : ""} ».`);
    renderList();
  }

  function makeDraggable(element, preset) {
    if (!folders) return;
    element.draggable = true;
    element.addEventListener("dragstart", (event) => {
      dragId = preset.id;
      element.classList.add("is-dragging");
      listEl.classList.add("is-dragging-any");
      if (event.dataTransfer) { event.dataTransfer.setData("text/plain", preset.id); event.dataTransfer.effectAllowed = "move"; if (window.ObsAvatarDrop) window.ObsAvatarDrop.writePayload(event.dataTransfer, preset); }
    });
    element.addEventListener("dragend", () => {
      dragId = "";
      element.classList.remove("is-dragging");
      listEl.classList.remove("is-dragging-any");
      listEl.querySelectorAll(".drop-target").forEach((node) => node.classList.remove("drop-target"));
    });
    element.addEventListener("dragover", (event) => {
      if (!dragId || dragId === preset.id) return;
      event.preventDefault();
      event.stopPropagation();
      element.classList.add("drop-target");
    });
    element.addEventListener("dragleave", () => element.classList.remove("drop-target"));
    element.addEventListener("drop", (event) => {
      if (!dragId || dragId === preset.id) return;
      event.preventDefault();
      event.stopPropagation();
      element.classList.remove("drop-target");
      const source = dragId;
      dragId = "";
      dropOnPreset(source, preset.id);
    });
  }

  function makeDropZone(element, folderId) {
    if (!folders) return;
    element.addEventListener("dragover", (event) => {
      if (!dragId) return;
      event.preventDefault();
      event.stopPropagation();
      element.classList.add("drop-target");
    });
    element.addEventListener("dragleave", (event) => {
      if (!element.contains(event.relatedTarget)) element.classList.remove("drop-target");
    });
    element.addEventListener("drop", (event) => {
      if (!dragId) return;
      event.preventDefault();
      event.stopPropagation();
      element.classList.remove("drop-target");
      const source = dragId;
      dragId = "";
      moveToFolder(source, folderId);
    });
  }

  function setStatus(message) {
    statusEl.textContent = message || "";
  }

  function notify(type, extra) {
    if (channel) channel.postMessage({ type, ...(extra || {}) });
  }

  function readPreferences() {
    try {
      const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "{}");
      return {
        bounce: stored.bounce === true,
        dimIdle: stored.dimIdle !== false,
      };
    } catch {
      return { bounce: false, dimIdle: true };
    }
  }

  function writePreferences() {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({
        bounce: animateInput.checked,
        dimIdle: dimInput.checked,
      }));
    } catch (error) {
      setStatus("Impossible d'enregistrer les préférences sur cet appareil.");
    }
  }

  function selected() {
    return presets.find((preset) => preset.id === selectedId) || null;
  }

  async function refreshQuota() {
    const target = $("ap-quota");
    try {
      if (navigator.storage && typeof navigator.storage.estimate === "function") {
        const estimate = await navigator.storage.estimate();
        const usedMb = (estimate.usage / (1024 * 1024)).toFixed(1);
        const quotaMb = Math.round(estimate.quota / (1024 * 1024));
        target.textContent = `Stockage utilisé : ${usedMb} Mo sur ${quotaMb} Mo disponibles.`;
        return;
      }
    } catch {}
    target.textContent = "";
  }

  function showLibrary() {
    clearTimeout(previewTimer);
    previewTimer = 0;
    editorView.hidden = true;
    libraryView.hidden = false;
    renderList();
  }

  function showEditor() {
    libraryView.hidden = true;
    editorView.hidden = false;
    renderEditor();
    restartSimulation();
  }

  function readActiveId() {
    let active = "";
    try { active = localStorage.getItem(ACTIVE_KEY) || ""; } catch {}
    return presets.some((preset) => preset.id === active) ? active : (presets[0] ? presets[0].id : "");
  }

  function setActive(id) {
    const preset = presets.find((candidate) => candidate.id === id);
    if (!preset) return;
    activeId = id;
    try { localStorage.setItem(ACTIVE_KEY, id); } catch {}
    notify("select-preset", { id });
    setStatus(`« ${preset.name} » est maintenant l'avatar actif dans l'appel.`);
    renderList();
  }

  // ===== Affichage de la bibliothèque (liste / grille), mémorisé sur cet appareil =====
  const VIEW_KEY = "webrtc-call-library-view-v1";
  const VIEW_DEFAULTS = { mode: "list", columns: 0, size: 64, showNames: true, image: "idle", settingsPresetView: "dropdown", settingsCount: 0, settingsSize: 40 };
  const IMAGE_KEYS = ["idle", "talking", "mutedImage", "deafenedImage"];
  const STATE_LABELS = { talking: "Parle", idle: "Repos", mutedImage: "Micro coupé", deafenedImage: "Sourd" };

  function readView() {
    try {
      const stored = JSON.parse(localStorage.getItem(VIEW_KEY) || "{}");
      const columns = Math.round(Number(stored.columns));
      const size = Math.round(Number(stored.size));
      return {
        // « Une seule rangée » affichait la même chose que la grille : retirée (ancien réglage lu comme « grille »).
        mode: stored.mode === "row" ? "grid" : (["list", "grid"].includes(stored.mode) ? stored.mode : VIEW_DEFAULTS.mode),
        columns: Number.isFinite(columns) ? Math.min(10, Math.max(0, columns)) : VIEW_DEFAULTS.columns,
        size: Number.isFinite(size) ? Math.min(240, Math.max(32, size)) : VIEW_DEFAULTS.size,
        showNames: stored.showNames !== false,
        image: IMAGE_KEYS.includes(stored.image) ? stored.image : VIEW_DEFAULTS.image,
        settingsPresetView: ["grid", "both"].includes(stored.settingsPresetView) ? stored.settingsPresetView : "dropdown",
        settingsCount: Number.isFinite(Math.round(Number(stored.settingsCount))) ? Math.min(100, Math.max(0, Math.round(Number(stored.settingsCount)))) : 0,
        settingsSize: Number.isFinite(Math.round(Number(stored.settingsSize))) && Number(stored.settingsSize) > 0 ? Math.min(96, Math.max(20, Math.round(Number(stored.settingsSize)))) : 40,
      };
    } catch {
      return { ...VIEW_DEFAULTS };
    }
  }

  let view = readView();

  function writeView() {
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* ignoré */ }
  }

  function syncViewControls() {
    $("ap-view-mode").value = view.mode;
    $("ap-view-columns").value = String(view.columns);
    $("ap-view-size").value = String(view.size);
    $("ap-view-size-value").textContent = `${view.size} px`;
    $("ap-view-names").checked = view.showNames;
    $("ap-view-image").value = view.image;
    $("ap-view-settings").value = view.settingsPresetView;
    $("ap-view-settings-count").value = String(view.settingsCount);
    if (![...$("ap-view-settings-count").options].some((option) => option.value === String(view.settingsCount))) {
      const extra = document.createElement("option");
      extra.value = String(view.settingsCount);
      extra.textContent = String(view.settingsCount);
      $("ap-view-settings-count").append(extra);
      $("ap-view-settings-count").value = String(view.settingsCount);
    }
    $("ap-view-settings-size").value = String(view.settingsSize);
    $("ap-view-settings-size-value").textContent = `${view.settingsSize} px`;
    // Colonnes : grille seulement. Nom / image montrée : grille (la liste montre toujours les 4 images).
    $("ap-view-columns-label").hidden = view.mode !== "grid";
    $("ap-view-names-label").hidden = view.mode === "list";
    $("ap-view-image-label").hidden = view.mode === "list";
  }

  function makeImage(src, className) {
    const img = document.createElement("img");
    img.className = className;
    img.alt = "";
    img.loading = "lazy";
    img.src = src;
    return img;
  }

  function makeActiveButton(preset, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = preset.id === activeId ? "Actif" : "Définir actif";
    button.disabled = preset.id === activeId;
    button.addEventListener("click", () => setActive(preset.id));
    return button;
  }

  // Session 30 : suppression directe depuis la bibliothèque (sans ouvrir l'éditeur).
  function makeDeleteButton(preset, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = "Supprimer";
    button.title = `Supprimer « ${preset.name} »`;
    button.setAttribute("aria-label", `Supprimer l'avatar ${preset.name}`);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      removePreset(preset);
    });
    return button;
  }

  function renderListRow(preset) {
    const item = document.createElement("li");
    item.className = "ap-row ap-row-multi" + (preset.id === activeId ? " is-active" : "");
    const nameButton = document.createElement("button");
    nameButton.type = "button";
    nameButton.className = "ap-row-name";
    nameButton.textContent = preset.name;
    nameButton.title = "Ouvrir les réglages de cet avatar";
    nameButton.addEventListener("click", () => selectPreset(preset.id));
    const images = document.createElement("div");
    images.className = "ap-row-images";
    const size = Math.max(32, view.size);
    for (const key of ["talking", "idle", "mutedImage", "deafenedImage"]) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "ap-row-cell";
      cell.title = `${STATE_LABELS[key]} — ouvrir les réglages de cet avatar`;
      cell.addEventListener("click", () => selectPreset(preset.id));
      const frame = document.createElement("span");
      frame.className = "ap-row-frame";
      frame.style.width = `${size}px`;
      frame.style.height = `${size}px`;
      const src = preset[key];
      if (src && DATA_URL_PATTERN.test(src)) frame.append(makeImage(src, "ap-row-thumb"));
      else frame.textContent = "vide";
      const caption = document.createElement("small");
      caption.textContent = STATE_LABELS[key];
      cell.append(frame, caption);
      images.append(cell);
    }
    item.append(nameButton, images, makeActiveButton(preset, "ap-set-active"), makeDeleteButton(preset, "ap-row-delete"));
    makeDraggable(item, preset);
    return item;
  }

  function renderCard(preset) {
    const item = document.createElement("li");
    item.className = "ap-card" + (preset.id === activeId ? " is-active" : "");
    const open = document.createElement("button");
    open.type = "button";
    open.className = "ap-card-open";
    open.title = `${preset.name} — ouvrir les réglages de cet avatar`;
    open.addEventListener("click", () => selectPreset(preset.id));
    const frame = document.createElement("span");
    frame.className = "ap-card-frame";
    frame.style.width = `${view.size}px`;
    frame.style.height = `${view.size}px`;
    const src = preset[view.image] || (view.image === "idle" ? preset.talking : "");
    if (src && DATA_URL_PATTERN.test(src)) frame.append(makeImage(src, "ap-card-thumb"));
    else frame.textContent = "vide";
    open.append(frame);
    if (view.showNames) {
      const name = document.createElement("span");
      name.className = "ap-card-name";
      name.style.maxWidth = `${Math.max(view.size, 64)}px`;
      name.textContent = preset.name;
      open.append(name);
    }
    item.append(open, makeActiveButton(preset, "ap-card-active"), makeDeleteButton(preset, "ap-card-delete"));
    makeDraggable(item, preset);
    return item;
  }

  function buildPresetList(items) {
    const list = document.createElement("ul");
    list.className = `ap-rows ap-mode-${view.mode}`;
    if (view.mode === "grid") {
      const cell = Math.max(view.size, 64) + 16;
      list.style.gridTemplateColumns = view.columns > 0
        ? `repeat(${view.columns}, minmax(0, 1fr))`
        : `repeat(auto-fill, minmax(${cell}px, 1fr))`;
    }
    items.forEach((preset) => list.appendChild(view.mode === "list" ? renderListRow(preset) : renderCard(preset)));
    return list;
  }

  // Icône de dossier unie (contour, couleur du texte), sans emoji.
  const FOLDER_ICON_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" focusable="false"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.3l2 2.2h8.7A1.5 1.5 0 0 1 21 8.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';

  function folderControls(folder) {
    const head = document.createElement("div");
    head.className = "ap-folder-head";
    const icon = document.createElement("span");
    icon.className = "ap-folder-icon";
    icon.innerHTML = FOLDER_ICON_SVG;
    icon.setAttribute("aria-hidden", "true");
    const name = document.createElement("input");
    name.type = "text";
    name.className = "ap-folder-name";
    name.maxLength = 60;
    name.value = folder.name;
    name.setAttribute("aria-label", "Nom du dossier");
    name.addEventListener("change", () => {
      folderState = folders.renameFolder(folderState, folder.id, name.value);
      saveFolders();
      renderList();
    });
    // Raccourci du dossier : toujours actif, il active (ou désactive) le dossier.
    const shortcutBtn = document.createElement("button");
    shortcutBtn.type = "button";
    shortcutBtn.className = "ap-folder-shortcut" + (folder.shortcut ? " is-on" : "");
    shortcutBtn.textContent = folder.shortcut ? `Raccourcis du dossier : ${folder.shortcut}` : "Raccourcis du dossier";
    shortcutBtn.title = folder.shortcut ? "Changer le raccourci du dossier" : "Définir un raccourci pour activer ce dossier";
    let capturing = false;
    function stopFolderCapture() {
      capturing = false;
      document.removeEventListener("keydown", onFolderKey, true);
      shortcutBtn.textContent = folder.shortcut ? `Raccourcis du dossier : ${folder.shortcut}` : "Raccourcis du dossier";
    }
    function onFolderKey(event) {
      if (event.key === "Escape") { event.preventDefault(); stopFolderCapture(); return; }
      const combo = window.AvatarShortcuts.comboFromEvent(event);
      if (!combo) return;
      event.preventDefault();
      event.stopPropagation();
      stopFolderCapture();
      const check = window.AvatarShortcuts.validate(combo);
      if (!check.ok) { setStatus(check.reason); return; }
      const result = folders.setFolderShortcut(folderState, presets, folder.id, check.combo);
      if (result.conflict) { setStatus(describeConflict(result.conflict, check.combo)); return; }
      const tempClash = describeTempClash(check.combo);
      if (tempClash) { setStatus(tempClash); return; }
      folderState = result.state;
      saveFolders();
      setStatus(`Raccourci ${check.combo} défini pour le dossier « ${folder.name} ».`);
      renderList();
    }
    shortcutBtn.addEventListener("click", () => {
      if (capturing) { stopFolderCapture(); return; }
      capturing = true;
      shortcutBtn.textContent = "Appuie sur la combinaison…";
      document.addEventListener("keydown", onFolderKey, true);
    });
    const clearShortcut = document.createElement("button");
    clearShortcut.type = "button";
    clearShortcut.className = "ap-folder-shortcut-clear";
    clearShortcut.textContent = "✕";
    clearShortcut.title = "Retirer le raccourci du dossier";
    clearShortcut.hidden = !folder.shortcut;
    clearShortcut.addEventListener("click", () => {
      folderState = folders.setFolderShortcut(folderState, presets, folder.id, "").state;
      saveFolders();
      setStatus("Raccourci du dossier retiré.");
      renderList();
    });
    const isActiveFolder = folderState.activeFolderId === folder.id;
    const active = document.createElement("button");
    active.type = "button";
    active.className = "ap-folder-active" + (isActiveFolder ? " is-on" : "");
    active.textContent = isActiveFolder ? "Dossier actif" : "Activer";
    active.title = isActiveFolder ? "Cliquer pour désactiver ce dossier" : "Activer ce dossier";
    active.addEventListener("click", () => {
      folderState = folders.setActiveFolder(folderState, isActiveFolder ? "" : folder.id);
      saveFolders();
      setStatus(isActiveFolder ? "Aucun dossier actif." : `Dossier « ${folder.name} » actif.`);
      renderList();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "ap-folder-delete";
    remove.textContent = "Supprimer le dossier";
    remove.title = "Supprimer le dossier";
    remove.addEventListener("click", async () => {
      if (!window.confirm(`Supprimer le dossier « ${folder.name} » ? Ses avatars sont conservés.`)) return;
      const result = folders.deleteFolder(folderState, presets, folder.id);
      folderState = result.state;
      saveFolders();
      await persistCleared(result.cleared.map((entry) => entry.id));
      setStatus(result.cleared.length ? `Dossier supprimé. Raccourcis en conflit retirés : ${result.cleared.map((entry) => entry.shortcut).join(", ")}.` : "Dossier supprimé : ses avatars sont conservés.");
      renderList();
    });
    head.append(icon, name, shortcutBtn, clearShortcut, active, remove);
    return head;
  }

  function renderList() {
    listEl.replaceChildren();
    countEl.textContent = `${presets.length} / ${MAX_PRESETS}`;
    $("ap-new").disabled = presets.length >= MAX_PRESETS;
    syncViewControls();
    listEl.style.removeProperty("grid-template-columns");
    if (folders) folderState = folders.prune(folderState, presets.map((preset) => preset.id));
    const layout = folders ? folders.layout(folderState, presets) : { folders: [], loose: presets };
    if (!layout.folders.length) {
      listEl.className = `ap-rows ap-mode-${view.mode}`;
      if (view.mode === "grid") {
        const cell = Math.max(view.size, 64) + 16;
        listEl.style.gridTemplateColumns = view.columns > 0
          ? `repeat(${view.columns}, minmax(0, 1fr))`
          : `repeat(auto-fill, minmax(${cell}px, 1fr))`;
      }
      layout.loose.forEach((preset) => listEl.appendChild(view.mode === "list" ? renderListRow(preset) : renderCard(preset)));
      return;
    }
    // Avec des dossiers : une pile verticale ; chaque dossier garde le mode d'affichage choisi.
    listEl.className = "ap-rows ap-folder-stack";
    layout.folders.forEach(({ folder, presets: members }) => {
      const block = document.createElement("li");
      const isActiveFolder = folderState.activeFolderId === folder.id;
      block.className = "ap-folder" + (isActiveFolder ? " is-active-folder" : "");
      block.dataset.folderId = folder.id;
      block.append(folderControls(folder));
      if (members.length) block.append(buildPresetList(members));
      else {
        const empty = document.createElement("p");
        empty.className = "ap-folder-empty";
        empty.textContent = "Dossier vide";
        block.append(empty);
      }
      makeDropZone(block, folder.id);
      listEl.appendChild(block);
    });
    const looseBlock = document.createElement("li");
    looseBlock.className = "ap-loose";
    const title = document.createElement("h3");
    title.className = "ap-loose-title";
    title.textContent = "Hors dossier";
    looseBlock.append(title, buildPresetList(layout.loose));
    makeDropZone(looseBlock, "");
    listEl.appendChild(looseBlock);
  }

  async function newFolder() {
    if (!folders) return;
    const result = folders.createFolder(folderState, `Dossier ${folderState.folders.length + 1}`);
    if (!result.folder) { setStatus(`Limite de ${folders.MAX_FOLDERS} dossiers atteinte.`); return; }
    folderState = result.state;
    saveFolders();
    setStatus("Dossier créé.");
    renderList();
  }

  function bindViewOptions() {
    // Réglages d'affichage rétractables (repliés par défaut, état mémorisé sur cet appareil).
    const viewDetails = $("ap-view-details");
    if (viewDetails) {
      try { viewDetails.open = localStorage.getItem("webrtc-call-library-view-open-v1") === "1"; } catch { /* ignoré */ }
      viewDetails.addEventListener("toggle", () => {
        try { localStorage.setItem("webrtc-call-library-view-open-v1", viewDetails.open ? "1" : "0"); } catch { /* ignoré */ }
      });
    }
    const update = (patch) => { view = { ...view, ...patch }; writeView(); renderList(); };
    $("ap-view-mode").addEventListener("change", (event) => update({ mode: event.target.value }));
    $("ap-view-columns").addEventListener("change", (event) => update({ columns: Number(event.target.value) }));
    $("ap-view-size").addEventListener("input", (event) => update({ size: Number(event.target.value) }));
    $("ap-view-names").addEventListener("change", (event) => update({ showNames: event.target.checked }));
    $("ap-view-image").addEventListener("change", (event) => update({ image: event.target.value }));
    $("ap-view-settings-count").addEventListener("change", (event) => {
      update({ settingsCount: Number(event.target.value) });
      notify("library-view", { settingsCount: Number(event.target.value) });
    });
    $("ap-view-settings-size").addEventListener("input", (event) => {
      update({ settingsSize: Number(event.target.value) });
      notify("library-view", { settingsSize: Number(event.target.value) });
    });
    $("ap-view-settings").addEventListener("change", (event) => {
      update({ settingsPresetView: event.target.value });
      notify("library-view", { settingsPresetView: event.target.value });
    });
  }

  // Menus « Paramétrage état parole / repos » : repliables, état d'ouverture mémorisé.
  function bindCollapsibleMenus() {
    const KEY = "webrtc-call-avatar-menus-v1";
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { saved = {}; }
    document.querySelectorAll("details.ap-collapsible[data-menu-key]").forEach((menu) => {
      const key = menu.dataset.menuKey;
      if (typeof saved[key] === "boolean") menu.open = saved[key];
      menu.addEventListener("toggle", () => {
        saved[key] = menu.open;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* stockage indisponible */ }
      });
    });
  }

  function showDims(id, src) {
    const el = $(id);
    if (!el) return;
    if (!src) { el.textContent = "—"; return; }
    const probe = new Image();
    probe.onload = () => { el.textContent = `${probe.naturalWidth}px par ${probe.naturalHeight}px`; };
    probe.onerror = () => { el.textContent = "—"; };
    probe.src = src;
  }

  function renderEditor() {
    const preset = selected();
    if (!preset) return;
    const values = anim.normalize(preset.anim);
    nameInput.value = preset.name;
    $("ap-shortcut").value = preset.shortcut || "";
    renderTempEditor(preset);
    renderFolderSelect(preset);
    $("ap-style").value = values.style;
    $("ap-idle-style").value = values.idleStyle;
    $("ap-spring-mode").value = values.springMode;
    $("ap-spring-on").value = values.springOn;
    $("ap-trans-mode").value = values.transMode;
    for (const [id, src] of [
      ["ap-idle-thumb", preset.idle],
      ["ap-talking-thumb", preset.talking],
      ["ap-muted-thumb", preset.mutedImage],
      ["ap-deafened-thumb", preset.deafenedImage],
    ]) {
      const thumb = $(id);
      if (src) { thumb.src = src; thumb.hidden = false; } else { thumb.removeAttribute("src"); thumb.hidden = true; }
      showDims(id.replace("-thumb", "-dims"), src);
    }
    Object.keys(animInputs).forEach((key) => {
      animInputs[key].value = String(values[key]);
      updateOutput(key, values[key]);
    });
    const preferences = readPreferences();
    animateInput.checked = preferences.bounce;
    dimInput.checked = preferences.dimIdle;
    bgUndoBtn.hidden = !bgUndo;
    renderPreview();
  }

  function renderFolderSelect(preset) {
    const select = $("ap-folder-select");
    if (!select || !folders) return;
    select.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Hors dossier";
    select.append(none);
    folderState.folders.forEach((folder) => {
      const option = document.createElement("option");
      option.value = folder.id;
      option.textContent = folder.name;
      select.append(option);
    });
    const current = folders.folderOf(folderState, preset.id);
    select.value = current ? current.id : "";
  }

  function updateOutput(key, value) {
    const output = animInputs[key].parentElement.querySelector("output");
    if (output) output.textContent = `${value}${units[key]}`;
  }

  function currentAnim() {
    const raw = { style: $("ap-style").value, idleStyle: $("ap-idle-style").value, springMode: $("ap-spring-mode").value, springOn: $("ap-spring-on").value, transMode: $("ap-trans-mode").value };
    Object.keys(animInputs).forEach((key) => { raw[key] = animInputs[key].value; });
    return anim.normalize(raw);
  }

  function renderPreview() {
    const preset = selected();
    if (!preset) return;
    const speaking = holdInput.checked || previewSpeaking;
    const stateValue = $("ap-preview-state") ? $("ap-preview-state").value : "normal";
    const source = anim.pickImage(preset, {
      speaking,
      muted: stateValue === "muted" || stateValue === "deafened",
      deafened: stateValue === "deafened",
    });
    if (source && DATA_URL_PATTERN.test(source)) {
      previewImage.src = source;
      previewImage.hidden = false;
      previewFallback.hidden = true;
    } else {
      previewImage.removeAttribute("src");
      previewImage.hidden = true;
      previewFallback.hidden = false;
    }
    anim.apply([previewImage, previewFallback], speaking, preset.anim, {
      animate: animateInput.checked,
      dim: dimInput.checked,
    });
  }

  function restartSimulation() {
    clearTimeout(previewTimer);
    previewTimer = 0;
    previewSpeaking = false;
    if (!simulateInput.checked || holdInput.checked) {
      renderPreview();
      return;
    }
    const step = () => {
      previewSpeaking = !previewSpeaking;
      renderPreview();
      previewTimer = setTimeout(step, previewSpeaking ? 2200 : 1400);
    };
    step();
  }

  async function persist(preset) {
    if (!presets.some((candidate) => candidate.id === preset.id)) return; // supprimé entre-temps : ne pas le recréer
    try {
      await store.savePreset(preset);
      notify("presets-changed", { id: preset.id });
      refreshQuota();
    } catch (error) {
      console.error("Impossible d'enregistrer le preset:", error);
      setStatus("Impossible d'enregistrer ce preset sur cet appareil.");
    }
  }

  function schedulePersist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const preset = selected();
      if (preset) persist(preset);
    }, 250);
  }

  function schedulePersistNow() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = 0;
    const preset = selected();
    if (preset) persist(preset);
  }

  function selectPreset(id) {
    selectedId = id;
    bgUndo = null;
    showEditor();
  }

  let ghostsPruned = false;
  async function loadPresets() {
    if (!store || !store.isStorageSupported || !store.isStorageSupported()) {
      setStatus("Le stockage des avatars n'est pas disponible dans ce navigateur.");
      return;
    }
    presets = (await store.listPresets()).map(normalizePreset);
    if (!ghostsPruned) {
      // À l'ouverture : les avatars vides créés automatiquement disparaissent s'il existe un vrai avatar.
      ghostsPruned = true;
      const real = presets.filter((p) => p.shortcut || p.idle || p.talking || p.mutedImage || p.deafenedImage || !/^(Avatar( \d+)?|Avatar local)$/.test(p.name));
      if (real.length) {
        for (const ghost of presets.filter((p) => !real.includes(p))) {
          await store.deletePreset(ghost.id);
          noteProfilePresetRemoved(ghost.id);
        }
        presets = real;
      }
    }
    if (folders) folderState = folders.prune(folders.read(localStorage), presets.map((preset) => preset.id));
    if (!presets.length) {
      const created = await store.savePreset({ id: store.makeId(), name: "Avatar 1", anim: anim.normalize() });
      presets = [normalizePreset(created)];
      notify("presets-changed", { id: created.id });
    }
    activeId = readActiveId();
    if (!presets.some((preset) => preset.id === selectedId)) selectedId = activeId;
    if (editorView.hidden) showLibrary(); else showEditor();
    refreshQuota();
  }

  function normalizePreset(preset) {
    return {
      ...preset,
      name: String(preset.name || "Avatar").slice(0, 80),
      idle: DATA_URL_PATTERN.test(preset.idle || "") ? preset.idle : "",
      talking: DATA_URL_PATTERN.test(preset.talking || "") ? preset.talking : "",
      mutedImage: DATA_URL_PATTERN.test(preset.mutedImage || "") ? preset.mutedImage : "",
      deafenedImage: DATA_URL_PATTERN.test(preset.deafenedImage || "") ? preset.deafenedImage : "",
      anim: anim.normalize(preset.anim),
      originals: preset.originals || {},
    };
  }

  async function newPreset(source) {
    if (presets.length >= MAX_PRESETS) {
      setStatus(`Limite atteinte : ${MAX_PRESETS} presets maximum. Supprime-en un avant d'en ajouter.`);
      return null;
    }
    const base = source || {};
    const preset = normalizePreset({
      id: store.makeId(),
      name: base.name || `Avatar ${presets.length + 1}`,
      idle: base.idle || "",
      talking: base.talking || "",
      mutedImage: base.mutedImage || "",
      deafenedImage: base.deafenedImage || "",
      anim: base.anim || anim.normalize(),
      createdAt: Date.now(),
    });
    presets.push(preset);
    await persist(preset);
    selectPreset(preset.id);
    return preset;
  }

  // Session 30 : cette fenêtre ne charge pas profil-sync.js. Sans trace de la suppression, la sauvegarde du profil
  // refusionnait le fichier (qui contient encore l'avatar) et TOUS les avatars supprimés revenaient à la réouverture.
  // On écrit donc la suppression dans les mêmes métadonnées que celles lues par profile-sync.js (clé hors préfixe).
  function noteProfilePresetRemoved(id) {
    if (typeof id !== "string" || !id) return;
    try {
      const meta = JSON.parse(localStorage.getItem("wrtc-profile-sync-meta-v1") || "{}") || {};
      const list = Array.isArray(meta.removedPresets) ? meta.removedPresets.filter((item) => typeof item === "string") : [];
      if (!list.includes(id)) list.push(id);
      meta.removedPresets = list.slice(-500);
      meta.updatedAt = Math.max(Number(meta.updatedAt) || 0, Date.now());
      localStorage.setItem("wrtc-profile-sync-meta-v1", JSON.stringify(meta));
    } catch (error) { /* stockage indisponible */ }
  }

  async function removePreset(target) {
    const preset = target && typeof target.id === "string" && !target.target ? target : selected();
    if (!preset) return;
    if (presets.length <= 1) {
      setStatus("Garde au moins un preset d'avatars.");
      return;
    }
    if (!window.confirm(`Supprimer le preset « ${preset.name} » ?`)) return;
    try {
      await store.deletePreset(preset.id);
    } catch (error) {
      console.error("Impossible de supprimer le preset:", error);
    }
    presets = presets.filter((candidate) => candidate.id !== preset.id);
    noteProfilePresetRemoved(preset.id);
    if (window.AvatarTemp) window.AvatarTemp.write(localStorage, window.AvatarTemp.removeEntry(readTempMap(), preset.id));
    notify("presets-changed", { id: presets[0].id, deleted: preset.id });
    if (activeId === preset.id) setActive(presets[0].id);
    selectedId = presets[0].id;
    showLibrary();
    refreshQuota();
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image illisible."));
      image.src = source;
    });
  }

  async function removeBackground(dataUrl, tolerance) {
    const image = await loadImage(dataUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    const result = window.AvatarBackground.removeSolidBackground(pixels.data, width, height, tolerance);
    if (result.reason !== "ok") return { dataUrl, reason: result.reason, changed: false };
    context.putImageData(pixels, 0, 0);
    const output = canvas.toDataURL("image/webp", 1);
    if (!DATA_URL_PATTERN.test(output) || output.length > 350000) {
      return { dataUrl, reason: "too-large", changed: false };
    }
    return { dataUrl: output, reason: "ok", changed: true };
  }

  const BACKGROUND_MESSAGES = {
    "no-solid-background": "pas de fond uni détecté, image gardée telle quelle",
    "already-transparent": "l'image est déjà transparente",
    "too-much": "détourage trop agressif, baisse la tolérance",
    "nothing-removed": "aucun pixel de fond retiré",
    "too-large": "image détourée trop volumineuse, original gardé",
    invalid: "détourage impossible sur cette image",
  };

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} Mo`;
    return `${Math.max(1, Math.round(value / 1024))} Ko`;
  }

  async function importImage(input, key) {
    const file = input.files && input.files[0];
    await importImageFile(file, key);
    input.value = "";
  }

  // Une emote choisie devient un fichier image ordinaire : même traitement que l'import depuis le disque.
  function pickEmoteFor(key) {
    if (!window.EmoteAvatar || !selected()) return;
    window.EmoteAvatar.openPicker({
      title: "Choisir une emote pour cet état",
      onPick: (file) => importImageFile(file, key),
    });
  }

  async function importImageFile(file, key) {
    const preset = selected();
    if (!preset || !file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setStatus("Choisis un PNG, JPEG, GIF ou WebP.");
      return;
    }
    try {
      const validation = await store.validateFile(file);
      setStatus("Traitement de l'image…");
      const generated = await store.generateProxy(file, (step) => {
        if (step && step.stage === "decode") setStatus(`Lecture de l'animation : ${step.done}/${step.total} images…`);
        else if (step && step.stage === "encode") setStatus(`Compression de l'animation (essai ${step.attempt})…`);
      });
      let proxy = generated.dataUrl;
      if (!DATA_URL_PATTERN.test(proxy)) throw new Error("Format d'image non reconnu ou proxy trop volumineux.");
      const notes = [];
      bgUndo = null;
      if (generated.animationLost) notes.push("animation illisible par le navigateur : première image conservée");
      if (generated.animated) {
        if ($("ap-remove-bg").checked) notes.push("détourage ignoré : il aplatirait l'animation");
        if (generated.compressed) {
          notes.push(`animation conservée et compressée de ${formatBytes(generated.originalBytes)} à ${formatBytes(generated.proxyBytes)}, ${generated.width}×${generated.height}, ${generated.frames} images`);
        } else {
          notes.push("animation conservée");
        }
      } else if ($("ap-remove-bg").checked) {
        try {
          const cleaned = await removeBackground(proxy, Number($("ap-remove-bg-tolerance").value));
          if (cleaned.changed) {
            bgUndo = { key, previous: proxy };
            proxy = cleaned.dataUrl;
            notes.push("fond supprimé");
          } else if (BACKGROUND_MESSAGES[cleaned.reason]) {
            notes.push(BACKGROUND_MESSAGES[cleaned.reason]);
          }
        } catch (error) {
          console.error("Détourage impossible:", error);
          notes.push("détourage impossible, image gardée telle quelle");
        }
      }
      if (store.isOpfsSupported && store.isOpfsSupported() && typeof store.writeOriginal === "function") {
        try {
          await store.ensureQuota(file.size);
          const original = await store.writeOriginal(preset.id, key, file, validation.type);
          if (original) {
            const previous = preset.originals && preset.originals[key];
            if (previous && previous.name) await store.removeOriginal(previous.name);
            preset.originals = { ...(preset.originals || {}), [key]: original };
          }
        } catch (storageError) {
          notes.push(storageError && storageError.message ? storageError.message : "original non conservé");
        }
      }
      preset[key] = proxy;
      await persist(preset);
      renderEditor();
      setStatus(notes.length ? `Image chargée (${notes.join(" ; ")}).` : "Image chargée.");
    } catch (error) {
      console.error("Erreur d'import:", error);
      setStatus(error && error.message ? error.message : "Fichier image invalide ou illisible.");
    }
  }

  function exportPreset() {
    const preset = selected();
    if (!preset) return;
    const payload = {
      format: "webrtc-call-avatar-preset",
      version: 1,
      name: preset.name,
      idle: preset.idle,
      talking: preset.talking,
      mutedImage: preset.mutedImage || "",
      deafenedImage: preset.deafenedImage || "",
      anim: anim.normalize(preset.anim),
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${preset.name.replace(/[^\w.-]+/g, "_") || "avatar"}.preset.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    setStatus("Preset exporté.");
  }

  async function importPresetFile(file) {
    if (!file) return;
    if (presets.length >= MAX_PRESETS) {
      setStatus(`Limite atteinte : ${MAX_PRESETS} presets maximum.`);
      return;
    }
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error("Fichier de preset trop volumineux.");
      const data = JSON.parse(await file.text());
      if (!data || data.format !== "webrtc-call-avatar-preset") throw new Error("Ce fichier n'est pas un preset d'avatars.");
      const idle = DATA_URL_PATTERN.test(data.idle || "") && data.idle.length <= 350000 ? data.idle : "";
      const talking = DATA_URL_PATTERN.test(data.talking || "") && data.talking.length <= 350000 ? data.talking : "";
      const mutedImage = DATA_URL_PATTERN.test(data.mutedImage || "") && data.mutedImage.length <= 350000 ? data.mutedImage : "";
      const deafenedImage = DATA_URL_PATTERN.test(data.deafenedImage || "") && data.deafenedImage.length <= 350000 ? data.deafenedImage : "";
      await newPreset({
        name: String(data.name || "Avatar importé").slice(0, 80),
        idle,
        talking,
        mutedImage,
        deafenedImage,
        anim: anim.normalize(data.anim),
      });
      setStatus("Preset importé.");
    } catch (error) {
      setStatus(error && error.message ? error.message : "Import impossible.");
    }
  }

  function bind() {
    $("ap-new").addEventListener("click", () => newPreset());
    $("ap-back").addEventListener("click", () => { schedulePersistNow(); showLibrary(); });
    $("ap-duplicate").addEventListener("click", () => {
      const preset = selected();
      if (preset) newPreset({ ...preset, name: `${preset.name} (copie)`.slice(0, 80) });
    });
    $("ap-delete").addEventListener("click", removePreset);
    $("ap-export").addEventListener("click", exportPreset);
    $("ap-import").addEventListener("change", (event) => {
      importPresetFile(event.target.files && event.target.files[0]);
      event.target.value = "";
    });
    const shortcutInput = $("ap-shortcut");
    const shortcutSet = $("ap-shortcut-set");
    let capturing = false;
    function stopCapture() {
      capturing = false;
      shortcutSet.textContent = "Définir";
      document.removeEventListener("keydown", onCaptureKey, true);
    }
    function onCaptureKey(event) {
      const shortcuts = window.AvatarShortcuts;
      if (event.key === "Escape") { event.preventDefault(); stopCapture(); return; }
      const combo = shortcuts.comboFromEvent(event);
      if (!combo) return;
      event.preventDefault();
      event.stopPropagation();
      const preset = selected();
      stopCapture();
      if (!preset) return;
      const check = shortcuts.validate(combo);
      if (!check.ok) { setStatus(check.reason); return; }
      const conflict = folders
        ? folders.findConflict(folderState, presets, { kind: "preset", id: preset.id }, check.combo)
        : shortcuts.findConflict(presets, preset.id, check.combo);
      if (conflict) { setStatus(folders ? describeConflict(conflict, check.combo) : `${check.combo} est déjà utilisé par « ${conflict.name} ».`); return; }
      const tempClash = describeTempClash(check.combo);
      if (tempClash) { setStatus(tempClash); return; }
      preset.shortcut = check.combo;
      shortcutInput.value = check.combo;
      setStatus(`Raccourci ${check.combo} défini pour « ${preset.name} ».`);
      persist(preset);
    }
    shortcutSet.addEventListener("click", () => {
      if (capturing) { stopCapture(); return; }
      capturing = true;
      shortcutSet.textContent = "Appuie sur la combinaison… (Échap pour annuler)";
      document.addEventListener("keydown", onCaptureKey, true);
    });
    $("ap-shortcut-clear").addEventListener("click", () => {
      const preset = selected();
      if (!preset) return;
      stopCapture();
      preset.shortcut = "";
      shortcutInput.value = "";
      setStatus("Raccourci retiré.");
      persist(preset);
    });
    bindTempShortcut();
    nameInput.addEventListener("input", () => {
      const preset = selected();
      if (!preset) return;
      preset.name = nameInput.value.trim().slice(0, 80) || preset.name;
      renderList();
      schedulePersist();
    });
    $("ap-idle-input").addEventListener("change", (event) => importImage(event.target, "idle"));
    $("ap-talking-input").addEventListener("change", (event) => importImage(event.target, "talking"));
    $("ap-muted-input").addEventListener("change", (event) => importImage(event.target, "mutedImage"));
    $("ap-deafened-input").addEventListener("change", (event) => importImage(event.target, "deafenedImage"));
    [["talking", "talking"], ["idle", "idle"], ["muted", "mutedImage"], ["deafened", "deafenedImage"]].forEach(([id, key]) => {
      const button = $(`ap-${id}-emote`);
      if (button) button.addEventListener("click", () => pickEmoteFor(key));
    });
    for (const [buttonId, key] of [["ap-talking-clear", "talking"], ["ap-idle-clear", "idle"], ["ap-muted-clear", "mutedImage"], ["ap-deafened-clear", "deafenedImage"]]) {
      $(buttonId).addEventListener("click", async () => {
        const preset = selected();
        if (!preset || !preset[key]) return;
        preset[key] = "";
        await persist(preset);
        renderEditor();
        setStatus(key === "talking" || key === "idle" ? "Image retirée : l'autre image (repos ou parle) sera utilisée si elle existe." : "Image retirée : l'avatar normal sera utilisé.");
      });
    }
    $("ap-preview-state").addEventListener("change", renderPreview);
    $("ap-remove-bg-tolerance").addEventListener("input", (event) => {
      $("ap-remove-bg-tolerance-value").textContent = event.target.value;
    });
    bgUndoBtn.addEventListener("click", async () => {
      const preset = selected();
      if (!preset || !bgUndo) return;
      preset[bgUndo.key] = bgUndo.previous;
      bgUndo = null;
      await persist(preset);
      renderEditor();
      setStatus("Détourage annulé.");
    });
    const onAnimChange = () => {
      const preset = selected();
      if (!preset) return;
      preset.anim = currentAnim();
      Object.keys(animInputs).forEach((key) => updateOutput(key, preset.anim[key]));
      renderPreview();
      schedulePersist();
    };
    $("ap-style").addEventListener("change", onAnimChange);
    $("ap-idle-style").addEventListener("change", onAnimChange);
    $("ap-spring-mode").addEventListener("change", onAnimChange);
    $("ap-spring-on").addEventListener("change", onAnimChange);
    $("ap-trans-mode").addEventListener("change", onAnimChange);
    Object.values(animInputs).forEach((input) => input.addEventListener("input", onAnimChange));
    [animateInput, dimInput].forEach((input) => input.addEventListener("change", () => {
      writePreferences();
      notify("presets-changed", { id: selectedId });
      renderPreview();
    }));
    simulateInput.addEventListener("change", restartSimulation);
    holdInput.addEventListener("change", restartSimulation);
    $("ap-reset-anim").addEventListener("click", () => {
      const preset = selected();
      if (!preset) return;
      preset.anim = anim.normalize();
      renderEditor();
      schedulePersist();
    });
    $("ap-use").addEventListener("click", () => setActive(selectedId));
    $("ap-folder-select").addEventListener("change", async (event) => {
      const preset = selected();
      if (!preset) return;
      await moveToFolder(preset.id, event.target.value);
      $("ap-shortcut").value = preset.shortcut || "";
    });
    if (channel) {
      channel.addEventListener("message", (event) => {
        // Un autre onglet a modifié les presets : on se resynchronise.
        if (event.data && event.data.type === "presets-changed" && event.data.source === "call") loadPresets();
        if (event.data && event.data.type === "folders-changed" && event.data.source === "call" && folders) { folderState = folders.read(localStorage); if (editorView.hidden) renderList(); }
      });
    }
  }

  // --- Détection de la voix : réglée ici, appliquée par la fenêtre d'appel (BroadcastChannel) ---
  function bindVoice() {
    const SENS_KEY = "webrtc-call-voice-sensitivity-v1";
    const REL_KEY = "webrtc-call-voice-release-v1";
    const sens = $("ap-voice-sensitivity");
    const rel = $("ap-voice-release");
    const fill = $("ap-voice-meter-fill");
    const meter = $("ap-voice-meter");
    if (!sens || !rel) return;
    const readNumber = (key, fallback) => {
      try {
        const raw = localStorage.getItem(key);
        const number = raw === null ? NaN : Number(raw);
        return Number.isFinite(number) ? number : fallback;
      } catch { return fallback; }
    };
    const show = () => {
      $("ap-voice-sensitivity-value").textContent = sens.value;
      $("ap-voice-release-value").textContent = `${rel.value} ms`;
    };
    sens.value = String(readNumber(SENS_KEY, 50));
    rel.value = String(readNumber(REL_KEY, 360));
    show();
    sens.addEventListener("input", () => {
      show();
      try { localStorage.setItem(SENS_KEY, sens.value); } catch { /* ignoré */ }
      if (channel) channel.postMessage({ type: "voice-settings", sensitivity: Number(sens.value) });
    });
    rel.addEventListener("input", () => {
      show();
      try { localStorage.setItem(REL_KEY, rel.value); } catch { /* ignoré */ }
      if (channel) channel.postMessage({ type: "voice-settings", release: Number(rel.value) });
    });
    if (!channel) return;
    channel.addEventListener("message", (event) => {
      const data = event.data || {};
      if (data.type === "voice-level" && fill) {
        fill.style.width = `${Number(data.level) || 0}%`;
        if (meter) meter.setAttribute("aria-valuenow", String(Number(data.level) || 0));
      }
      if (data.type === "voice-settings-state") {
        if (Number.isFinite(data.sensitivity)) sens.value = String(data.sensitivity);
        if (Number.isFinite(data.release)) rel.value = String(data.release);
        show();
      }
    });
    channel.postMessage({ type: "voice-listen", on: true });
    window.addEventListener("pagehide", () => channel.postMessage({ type: "voice-listen", on: false }));
  }

  $("ap-new-folder").addEventListener("click", newFolder);
  // Le dossier actif peut aussi changer dans l'appel (raccourci de dossier, clic dans Réglages) : on se resynchronise.
  window.addEventListener("storage", (event) => {
    if (folders && event.key === folders.STORAGE_KEY) {
      folderState = folders.read(localStorage);
      if (editorView.hidden) renderList(); else renderFolderSelect(selected() || {});
    }
  });
  bindCollapsibleMenus();
  bind();
  bindViewOptions();
  bindVoice();
  loadPresets().catch((error) => {
    console.error("Impossible de charger les presets:", error);
    setStatus("Impossible de charger les presets d'avatars.");
  });
})();
