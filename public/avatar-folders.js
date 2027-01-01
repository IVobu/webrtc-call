(function (global) {
  "use strict";

  // Dossiers d'avatars (session 15, règle des raccourcis revue en session 19). Un dossier regroupe des avatars ;
  // un seul dossier est « actif » à la fois. Un dossier PEUT avoir un raccourci : il l'active (ou le désactive).
  // Qui répond à un raccourci :
  //  - raccourci d'un DOSSIER : toujours actif (même quand un dossier est actif) ;
  //  - aucun dossier actif    : avatars hors dossier actifs, avatars rangés en dossier désactivés ;
  //  - un dossier actif       : seuls les avatars de CE dossier répondent, les avatars hors dossier sont désactivés.
  // Conséquence : un avatar de dossier ne peut pas entrer en conflit avec un avatar hors dossier (jamais actifs
  // en même temps) ni avec un avatar d'un autre dossier. Les seuls conflits possibles : deux avatars de la même
  // portée (même dossier, ou les deux hors dossier) et tout raccourci de dossier contre n'importe quel autre.
  // Tout est stocké dans UNE clé localStorage (synchronisée par le profil : préfixe webrtc-call-).

  const STORAGE_KEY = "webrtc-call-avatar-folders-v1";
  const MAX_FOLDERS = 50;

  function norm(value) {
    const shortcuts = global.AvatarShortcuts;
    return shortcuts && shortcuts.normalize ? shortcuts.normalize(value) : String(value || "").trim();
  }

  function emptyState() {
    return { folders: [], activeFolderId: "" };
  }

  function sanitize(raw) {
    const state = emptyState();
    if (!raw || typeof raw !== "object") return state;
    const seenFolders = new Set();
    const seenPresets = new Set();
    (Array.isArray(raw.folders) ? raw.folders : []).slice(0, MAX_FOLDERS).forEach((folder) => {
      if (!folder || typeof folder.id !== "string" || !folder.id || seenFolders.has(folder.id)) return;
      seenFolders.add(folder.id);
      const presetIds = [];
      (Array.isArray(folder.presetIds) ? folder.presetIds : []).forEach((id) => {
        // Un avatar ne peut être que dans un seul dossier.
        if (typeof id === "string" && id && !seenPresets.has(id)) { seenPresets.add(id); presetIds.push(id); }
      });
      state.folders.push({
        id: folder.id,
        name: String(folder.name || "Dossier").slice(0, 60),
        presetIds,
        shortcut: "",
      });
    });
    // Raccourcis de dossier : normalisés, jamais en double (le premier dossier garde le raccourci).
    const seenShortcuts = new Set();
    state.folders.forEach((folder, index) => {
      const source = (Array.isArray(raw.folders) ? raw.folders : []).find((candidate) => candidate && candidate.id === folder.id);
      const combo = norm(source && source.shortcut).slice(0, 40);
      if (combo && !seenShortcuts.has(combo)) { seenShortcuts.add(combo); folder.shortcut = combo; }
    });
    if (typeof raw.activeFolderId === "string" && seenFolders.has(raw.activeFolderId)) state.activeFolderId = raw.activeFolderId;
    return state;
  }

  function read(storage) {
    try { return sanitize(JSON.parse(storage.getItem(STORAGE_KEY) || "null")); } catch (error) { return emptyState(); }
  }

  function write(storage, state) {
    try { storage.setItem(STORAGE_KEY, JSON.stringify(sanitize(state))); return true; } catch (error) { return false; }
  }

  function makeId() {
    return `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function clone(state) { return sanitize(JSON.parse(JSON.stringify(state))); }

  // Retire les avatars supprimés ; un dossier vide est conservé (l'utilisateur le vide ou le supprime lui-même).
  function prune(state, presetIds) {
    const next = clone(state);
    const known = new Set(presetIds || []);
    next.folders.forEach((folder) => { folder.presetIds = folder.presetIds.filter((id) => known.has(id)); });
    return next;
  }

  function folderOf(state, presetId) {
    return state.folders.find((folder) => folder.presetIds.includes(presetId)) || null;
  }

  function getFolder(state, folderId) {
    return state.folders.find((folder) => folder.id === folderId) || null;
  }

  function activeFolder(state) {
    return getFolder(state, state.activeFolderId);
  }

  // Portées : "" = avatars hors dossier ; id de dossier = avatars de ce dossier ; "*" = raccourci de dossier (toujours actif).
  const FOLDER_SHORTCUT_SCOPE = "*";

  // Éléments à contrôler : { key, kind: "preset" | "folder", id, name, shortcut, scope }.
  function scopedItems(state, presets) {
    const items = [];
    state.folders.forEach((folder) => {
      items.push({ key: `folder:${folder.id}`, kind: "folder", id: folder.id, name: folder.name, shortcut: norm(folder.shortcut), scope: FOLDER_SHORTCUT_SCOPE });
    });
    (presets || []).forEach((preset) => {
      if (!preset) return;
      const folder = folderOf(state, preset.id);
      items.push({ key: `preset:${preset.id}`, kind: "preset", id: preset.id, name: preset.name, shortcut: norm(preset.shortcut), scope: folder ? folder.id : "" });
    });
    return items;
  }

  // Deux portées sont actives en même temps si l'une est un raccourci de dossier ("*") ou si c'est la même portée.
  // Hors dossier ("") et dossier ne se recouvrent jamais : un dossier actif désactive les avatars hors dossier.
  function scopesOverlap(a, b) {
    return a === FOLDER_SHORTCUT_SCOPE || b === FOLDER_SHORTCUT_SCOPE || a === b;
  }

  // Autre élément en conflit avec `combo` pour l'élément (kind, id) placé dans la portée `scope`, ou null.
  function findConflict(state, presets, target, combo) {
    const wanted = norm(combo);
    if (!wanted) return null;
    const key = `${target.kind}:${target.id}`;
    const scope = target.scope !== undefined ? target.scope
      : (target.kind === "folder" ? FOLDER_SHORTCUT_SCOPE
        : (folderOf(state, target.id) ? folderOf(state, target.id).id : ""));
    return scopedItems(state, presets).find((item) =>
      item.key !== key && item.shortcut === wanted && scopesOverlap(scope, item.scope)) || null;
  }

  // Qui répond à ce raccourci MAINTENANT ? { type: "folder", folder } | { type: "preset", preset, folder } | null
  // 1) un raccourci de dossier répond toujours ; 2) sinon, avec un dossier actif seuls ses avatars répondent,
  // et sans dossier actif seuls les avatars hors dossier répondent.
  function resolve(state, presets, combo) {
    const wanted = norm(combo);
    if (!wanted) return null;
    const hitFolder = state.folders.find((folder) => norm(folder.shortcut) === wanted);
    if (hitFolder) return { type: "folder", folder: hitFolder };
    const active = activeFolder(state);
    for (const preset of presets || []) {
      if (!preset || norm(preset.shortcut) !== wanted) continue;
      const folder = folderOf(state, preset.id);
      if (active ? (folder && folder.id === active.id) : !folder) return { type: "preset", preset, folder };
    }
    return null;
  }

  // Place un avatar dans un dossier ("" = hors dossier). Si son raccourci entre en conflit dans la nouvelle portée,
  // il est retiré (jamais de raccourci ambigu). Renvoie { state, cleared } ; `cleared` = raccourci retiré, sinon "".
  function movePreset(state, presets, presetId, folderId) {
    const next = clone(state);
    next.folders.forEach((folder) => { folder.presetIds = folder.presetIds.filter((id) => id !== presetId); });
    const destination = folderId ? getFolder(next, folderId) : null;
    if (destination) destination.presetIds.push(presetId);
    const preset = (presets || []).find((candidate) => candidate && candidate.id === presetId);
    let cleared = "";
    if (preset && preset.shortcut) {
      const conflict = findConflict(next, presets, { kind: "preset", id: presetId }, preset.shortcut);
      if (conflict) { cleared = preset.shortcut; preset.shortcut = ""; }
    }
    return { state: next, cleared };
  }

  // Dépose un avatar SUR un autre : crée un dossier contenant les deux (ou range dans le dossier de la cible).
  function dropOnPreset(state, presets, sourceId, targetId, folderName) {
    if (sourceId === targetId) return { state, cleared: [], folderId: "" };
    const target = folderOf(state, targetId);
    if (target) {
      const moved = movePreset(state, presets, sourceId, target.id);
      return { state: moved.state, cleared: moved.cleared ? [moved.cleared] : [], folderId: target.id };
    }
    if (state.folders.length >= MAX_FOLDERS) return { state, cleared: [], folderId: "", error: `Limite de ${MAX_FOLDERS} dossiers atteinte.` };
    const next = clone(state);
    next.folders.forEach((folder) => { folder.presetIds = folder.presetIds.filter((id) => id !== sourceId); });
    const folder = { id: makeId(), name: String(folderName || "Dossier").slice(0, 60), presetIds: [targetId], shortcut: "" };
    next.folders.push(folder);
    const first = movePreset(next, presets, targetId, folder.id);
    const second = movePreset(first.state, presets, sourceId, folder.id);
    return { state: second.state, cleared: [first.cleared, second.cleared].filter(Boolean), folderId: folder.id };
  }

  function createFolder(state, name) {
    if (state.folders.length >= MAX_FOLDERS) return { state, folder: null };
    const next = clone(state);
    const folder = { id: makeId(), name: String(name || `Dossier ${next.folders.length + 1}`).slice(0, 60), presetIds: [], shortcut: "" };
    next.folders.push(folder);
    return { state: next, folder };
  }

  function renameFolder(state, folderId, name) {
    const next = clone(state);
    const folder = getFolder(next, folderId);
    if (folder) folder.name = String(name || folder.name).trim().slice(0, 60) || folder.name;
    return next;
  }

  // Supprime le dossier ; ses avatars retrouvent la portée globale : un raccourci qui entre en conflit avec un
  // autre avatar (même dossier d'ailleurs, ou hors dossier) est supprimé. `cleared` = [{ id, shortcut }].
  function deleteFolder(state, presets, folderId) {
    let next = clone(state);
    const folder = getFolder(next, folderId);
    if (!folder) return { state, cleared: [] };
    const members = folder.presetIds.slice();
    next.folders = next.folders.filter((candidate) => candidate.id !== folderId);
    if (next.activeFolderId === folderId) next.activeFolderId = "";
    const cleared = [];
    members.forEach((id) => {
      const preset = (presets || []).find((candidate) => candidate && candidate.id === id);
      if (preset && preset.shortcut && findConflict(next, presets, { kind: "preset", id }, preset.shortcut)) {
        cleared.push({ id, shortcut: preset.shortcut });
        preset.shortcut = "";
      }
    });
    return { state: next, cleared };
  }

  // Donne (ou retire, avec combo vide) le raccourci d'un dossier. `conflict` non nul = refusé (état inchangé).
  function setFolderShortcut(state, presets, folderId, combo) {
    const next = clone(state);
    const folder = getFolder(next, folderId);
    if (!folder) return { state, conflict: null };
    const wanted = norm(combo);
    if (wanted) {
      const conflict = findConflict(next, presets, { kind: "folder", id: folderId }, wanted);
      if (conflict) return { state, conflict };
    }
    folder.shortcut = wanted;
    return { state: next, conflict: null };
  }

  function setActiveFolder(state, folderId) {
    const next = clone(state);
    next.activeFolderId = getFolder(next, folderId) ? folderId : "";
    return next;
  }

  // Liste affichée : dossiers (avec leurs avatars) puis avatars hors dossier, ordre de la bibliothèque conservé.
  function layout(state, presets) {
    const byId = new Map((presets || []).map((preset) => [preset.id, preset]));
    const inFolder = new Set();
    const folders = state.folders.map((folder) => {
      const members = folder.presetIds.map((id) => byId.get(id)).filter(Boolean);
      members.forEach((preset) => inFolder.add(preset.id));
      return { folder, presets: members };
    });
    return { folders, loose: (presets || []).filter((preset) => preset && !inFolder.has(preset.id)) };
  }

  const api = {
    STORAGE_KEY, MAX_FOLDERS, emptyState, sanitize, read, write, prune, folderOf, getFolder, activeFolder,
    FOLDER_SHORTCUT_SCOPE, scopedItems, findConflict, resolve, movePreset, dropOnPreset, createFolder, renameFolder,
    deleteFolder, setFolderShortcut, setActiveFolder, layout,
  };
  global.AvatarFolders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
