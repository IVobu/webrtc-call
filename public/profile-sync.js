// V35.14 : trace de diagnostic (console seulement, ne change rien au fonctionnement).
(function () {
  if (typeof window === "undefined" || !window.FileSystemHandle) return;
  const wrap = (proto, name) => {
    const original = proto && proto[name];
    if (typeof original !== "function") return;
    proto[name] = function (...args) {
      const active = window.navigator.userActivation ? window.navigator.userActivation.isActive : "?";
      const from = String(new Error().stack || "").split("\n").slice(2, 4).map((line) => line.trim()).join(" | ");
      const label = `[PROFIL] ${name} « ${this.name} » clic récent=${active} ${from}`;
      return original.apply(this, args).then(
        (value) => { console.log(label, "->", typeof value === "string" ? value : "OK"); return value; },
        (error) => { console.log(label, "-> ERREUR", error.name, error.message); throw error; });
    };
  };
  ["queryPermission", "requestPermission"].forEach((name) => wrap(window.FileSystemHandle.prototype, name));
  wrap(window.FileSystemFileHandle && window.FileSystemFileHandle.prototype, "createWritable");
})();

"use strict";
// Session 9 : profil automatique. Les réglages et les presets d'avatar de CHAQUE personne sont
// sauvegardés tout seuls dans un fichier JSON sur SON ordinateur (Documents proposé par défaut, avec
// Téléchargements en repli), puis rechargés automatiquement quand elle ouvre l'appli, quel que soit le serveur / le lien.
//
// Pourquoi un fichier : le stockage du navigateur (localStorage, IndexedDB) est propre à
// l'adresse du site. Quand quelqu'un d'autre héberge, l'adresse change et tout paraît perdu.
// Un fichier choisi une fois sur le disque de l'utilisateur ne dépend pas de l'adresse.
// V35.4 : le profil reste UNIQUEMENT dans ce fichier local. Aucune copie n'est envoyée au serveur
// et aucun pseudo n'est utilisé pour retrouver un profil.
// V35.5 : le sélecteur « Ouvrir » ne donne que la lecture. L'écriture est demandée par un clic
// séparé (« Autoriser l'écriture »), sinon le navigateur refusait la permission et le fichier
// restait en lecture seule. Le fichier reste dans Documents quand Windows l'autorise.
// V35.6 : quand Opera GX a mémorisé un refus, requestPermission ne redemande plus rien. Le bouton
// « Choisir en écriture » rouvre alors le sélecteur d'enregistrement, qui accorde l'écriture dans
// le même geste, sans effacer le fichier (il est relu avant la première écriture).
//
// V35.7 : (1) « Retrouver mon fichier » passe par le sélecteur d'enregistrement : l'écriture est accordée dans le même
// geste, sans seconde demande qui pouvait ne jamais s'afficher ; (2) la demande d'écriture n'est plus lancée en même temps
// que storage.persist() (deux demandes simultanées pouvaient faire refuser la première, comptée à tort comme « refus
// mémorisé ») ; (3) chaque écriture est relue (taille) et la vraie erreur du navigateur est affichée ; (4) les modifications
// non sauvegardées sont signalées et une copie peut toujours être téléchargée.
//
// Le navigateur impose un geste de l'utilisateur pour accéder à un fichier : une seule fois par
// adresse de site (choisir ou créer le fichier), puis la synchro est automatique. Chrome / Edge /
// Opera uniquement (API File System Access) ; ailleurs, import/export manuel.
(function (global) {
  const PREFIX = "webrtc-call-";
  // V34.13 : « webrtc-call-room-sounds-v1 » (V34.12 : jusqu'à 1,2 M caractères) saturait le stockage du navigateur (~5 M) : jamais copiée, jamais restaurée.
  const EXCLUDED = new Set(["webrtc-call-client-id-v1", "webrtc-call-room-sounds-v1"]); // l'identité technique n'est jamais copiée
  const META_KEY = "wrtc-profile-sync-meta-v1"; // hors préfixe : jamais synchronisé
  const READONLY_NOTICE_KEY = "wrtc-profile-readonly-notice-v1"; // avertissement après un import en lecture seule
  const APP = "webrtc-call-profile";
  const VERSION = 2;
  const FILE_NAME = "webrtc-call-reglages.json";
  const SOUND_KINDS = ["join", "leave", "notify"];
  const SOUND_RE = /^data:audio\/(mpeg|mp3|ogg|wav|x-wav|webm|mp4|aac|x-m4a|flac);base64,[A-Za-z0-9+/]+={0,2}$/;
  const MAX_SOUND = 400000; // même limite que public/room-sounds.js
  // V35.5 : le sélecteur de fichier propose Documents (le dossier demandé par l'utilisateur). Si Windows
  // refuse l'écriture, le bandeau propose de choisir un autre fichier (Téléchargements) ou d'autoriser le navigateur.
  const PICKER_ID = "webrtccallsettings2";
  const DB_NAME = "webrtc-call-profile-sync-v1";
  const DB_STORE = "handles";
  const SAVE_DELAY_MS = 2000;
  const MAX_VALUE = 5_000_000;
  const MAX_DATA_URL = 8_000_000; // ancienne limite (1,4 Mo) : des avatars animés valides de vieilles sauvegardes étaient écartés en silence
  const DATA_URL_RE = /^data:image\/(png|jpe?g|gif|webp)(;[a-z0-9=._+-]+)*;base64,[A-Za-z0-9+/\s]+={0,2}$/i;
  const PRESET_IMAGE_FIELDS = ["idle", "talking", "mutedImage", "deafenedImage"];
  const FILE_TYPES = [{ description: "Réglages WebRTC Call", accept: { "application/json": [".json"] } }];

  // ---------- Cœur : pur, testable sans navigateur ----------
  function createCore(env) {
    const storage = env.storage;
    const now = env.now || Date.now;

    function isSyncKey(key) {
      return typeof key === "string" && key.startsWith(PREFIX) && !EXCLUDED.has(key);
    }

    function collectSettings() {
      const settings = {};
      try {
        for (let i = 0; i < storage.length; i += 1) {
          const key = storage.key(i);
          if (isSyncKey(key)) settings[key] = String(storage.getItem(key));
        }
      } catch (error) {
        console.error("Lecture des réglages impossible:", error);
      }
      return settings;
    }

    function ids(list) {
      return Array.isArray(list) ? list.filter((item) => typeof item === "string" && item).slice(-500) : [];
    }
    function readMeta() {
      try {
        const meta = JSON.parse(storage.getItem(META_KEY) || "{}");
        return {
          updatedAt: Number(meta.updatedAt) || 0,
          linked: meta.linked === true,
          fileName: typeof meta.fileName === "string" ? meta.fileName : "",
          removedKeys: ids(meta.removedKeys),
          removedPresets: ids(meta.removedPresets),
          removedSounds: ids(meta.removedSounds).filter((kind) => SOUND_KINDS.includes(kind)),
        };
      } catch (error) {
        return { updatedAt: 0, linked: false, fileName: "", removedKeys: [], removedPresets: [], removedSounds: [] };
      }
    }

    function writeMeta(patch) {
      const meta = { ...readMeta(), ...patch };
      try { storage.setItem(META_KEY, JSON.stringify(meta)); } catch (error) { /* quota : sans gravité */ }
      return meta;
    }

    // Suppressions VOLONTAIRES faites ici (réinitialisation, suppression d'un preset) : seules elles retirent
    // quelque chose du fichier. Tout le reste est fusionné, voir mergeForPush.
    function noteRemovedKeys(keys) {
      const list = (keys || []).filter((key) => isSyncKey(key));
      if (!list.length) return;
      writeMeta({ removedKeys: Array.from(new Set(readMeta().removedKeys.concat(list))) });
    }
    function unnoteKey(key) {
      const meta = readMeta();
      if (meta.removedKeys.includes(key)) writeMeta({ removedKeys: meta.removedKeys.filter((item) => item !== key) });
    }
    function notePresetRemoved(id) {
      if (typeof id !== "string" || !id) return;
      const meta = readMeta();
      if (!meta.removedPresets.includes(id)) writeMeta({ removedPresets: meta.removedPresets.concat(id) });
    }
    function unnotePreset(id) {
      const meta = readMeta();
      if (meta.removedPresets.includes(id)) writeMeta({ removedPresets: meta.removedPresets.filter((item) => item !== id) });
    }
    function clearRemoved() {
      const meta = readMeta();
      if (meta.removedKeys.length || meta.removedPresets.length || meta.removedSounds.length) writeMeta({ removedKeys: [], removedPresets: [], removedSounds: [] });
    }
    // V34.14 : sons de salle. « Son d'origine » choisi ici = suppression volontaire (sinon la fusion ressusciterait le son du fichier).
    function noteSoundRemoved(kind) {
      if (!SOUND_KINDS.includes(kind)) return;
      const meta = readMeta();
      if (!meta.removedSounds.includes(kind)) writeMeta({ removedSounds: meta.removedSounds.concat(kind) });
    }
    function unnoteSound(kind) {
      const meta = readMeta();
      if (meta.removedSounds.includes(kind)) writeMeta({ removedSounds: meta.removedSounds.filter((item) => item !== kind) });
    }
    function cleanSounds(value) {
      const out = { join: "", leave: "", notify: "" };
      if (env.sanitizeSounds) return Object.assign(out, env.sanitizeSounds(value));
      if (value && typeof value === "object") SOUND_KINDS.forEach((kind) => { if (typeof value[kind] === "string" && value[kind].length <= MAX_SOUND && SOUND_RE.test(value[kind])) out[kind] = value[kind]; });
      return out;
    }

    // Date de dernière modification locale, strictement croissante.
    function touch() {
      const meta = readMeta();
      return writeMeta({ updatedAt: Math.max(now(), meta.updatedAt + 1) }).updatedAt;
    }

    // Avatar « fantôme » : créé tout seul (nom par défaut), sans image ni raccourci. Il n'est ni enregistré ni rechargé
    // tant qu'un vrai avatar existe ; chaque nouveau lien en ajoutait un au fichier.
    function withoutGhosts(presets) {
      const real = presets.filter((p) => p.shortcut || PRESET_IMAGE_FIELDS.some((field) => p[field]) || !/^(Avatar( \d+)?|Avatar local)$/.test(p.name || ""));
      return real.length ? real : presets.slice(0, 1);
    }

    function validPreset(preset) {
      if (!preset || typeof preset !== "object" || typeof preset.id !== "string" || !preset.id || preset.id.length > 200) return false;
      return PRESET_IMAGE_FIELDS.every((field) => {
        const value = preset[field];
        return value === undefined || value === "" || (typeof value === "string" && value.length <= MAX_DATA_URL && DATA_URL_RE.test(value));
      });
    }

    // Un preset dont CERTAINES images sont invalides n'est plus supprimé en entier : les images invalides sont vidées, le reste est gardé.
    // Écarté seulement s'il avait des images et qu'aucune n'est valable. Renvoie { preset, bad } ou null.
    function sanitizePreset(preset) {
      if (!preset || typeof preset !== "object" || typeof preset.id !== "string" || !preset.id || preset.id.length > 200) return null;
      let bad = 0;
      let good = 0;
      const clean = { ...preset };
      PRESET_IMAGE_FIELDS.forEach((field) => {
        const value = preset[field];
        if (value === undefined || value === "") return;
        if (typeof value === "string" && value.length <= MAX_DATA_URL && DATA_URL_RE.test(value)) { good += 1; return; }
        bad += 1;
        clean[field] = "";
      });
      if (bad && !good) return null;
      return { preset: clean, bad };
    }

    function getStore() {
      const store = env.getAvatarStore ? env.getAvatarStore() : null;
      return store && store.isStorageSupported() ? store : null;
    }

    // Presets locaux pour le fichier. complete=false si la lecture a échoué : on ne supprimera alors rien ailleurs.
    // V34.14 : { ok, sounds } ; ok=false si la base des sons est illisible (on n'écrase alors rien dans le fichier).
    async function readLocalSounds() {
      const soundStore = env.getSoundStore ? env.getSoundStore() : null;
      if (!soundStore) return { ok: false, sounds: null };
      try { return { ok: true, sounds: cleanSounds(await soundStore.readAll()) }; }
      catch (error) { console.error("Lecture des sons de salle impossible:", error); return { ok: false, sounds: null }; }
    }
    async function readLocalPresets() {
      const sounds = await readLocalSounds();
      const store = getStore();
      if (!store) return { presets: [], complete: false, sounds };
      try {
        const list = await store.listPresets();
        return { presets: list.map((preset) => ({ ...preset, originals: {} })), complete: true, sounds };
      } catch (error) {
        console.error("Lecture des presets impossible:", error);
        return { presets: [], complete: false, sounds };
      }
    }

    function buildPayload(presetState) {
      const meta = readMeta();
      return {
        app: APP,
        version: VERSION,
        updatedAt: meta.updatedAt || now(),
        savedAt: new Date(now()).toISOString(),
        settings: collectSettings(),
        presetsComplete: presetState.complete === true,
        presets: withoutGhosts(presetState.presets),
        // V34.14 : champ dédié (hors « settings » donc hors localStorage). Absent si la lecture locale a échoué.
        ...(presetState.sounds && presetState.sounds.ok ? { roomSounds: presetState.sounds.sounds } : {}),
      };
    }

    // Retourne le profil nettoyé, ou null si le texte n'est pas un profil de l'application.
    function parse(text) {
      let data;
      try { data = JSON.parse(text); } catch (error) { return null; }
      if (!data || data.app !== APP || !data.settings || typeof data.settings !== "object") return null;
      const settings = {};
      Object.entries(data.settings).forEach(([key, value]) => {
        if (isSyncKey(key) && typeof value === "string" && value.length <= MAX_VALUE) settings[key] = value;
      });
      const rawPresets = Array.isArray(data.presets) ? data.presets : [];
      const presets = [];
      let degraded = 0;
      rawPresets.forEach((item) => {
        const result = sanitizePreset(item);
        if (!result) { degraded += 1; return; }
        if (result.bad) degraded += 1;
        presets.push(result.preset);
      });
      return {
        updatedAt: Number(data.updatedAt) || Date.parse(data.exportedAt || "") || 0, // v1 = export manuel de la session 8
        settings,
        roomSounds: data.roomSounds && typeof data.roomSounds === "object" ? cleanSounds(data.roomSounds) : null, // null : fichier sans ce champ (ancienne version)
        presetsComplete: data.presetsComplete === true && degraded === 0, // un preset écarté : jamais de suppression locale en miroir
        presets: withoutGhosts(presets),
        degraded, // nombre de presets écartés ou dont une image était invalide
      };
    }

    function sameSettings(a, b) {
      const keysA = Object.keys(a).sort();
      const keysB = Object.keys(b).sort();
      return keysA.length === keysB.length && keysA.every((key, i) => key === keysB[i] && a[key] === b[key]);
    }

    // Applique le profil du fichier. mirror=true : le fichier fait foi (ce qui n'y est plus est supprimé ici) ;
    // mirror=false (première liaison) : fusion, on ne supprime rien.
    // joinRoom attend la fin de l'application du profil avant de lire nom et couleur.
    function apply(profile, options) {
      const done = applyNow(profile, options);
      globalThis.profileApplying = done.catch(() => {});
      return done;
    }

    async function applyNow(profile, { mirror }) {
      const result = { settingsChanged: 0, presetsSaved: 0, presetsDeleted: 0 };
      const before = collectSettings();
      // V34.13 : les petits réglages d'abord (pseudo, raccourcis…), les gros ensuite ; une écriture refusée (stockage plein)
      // est comptée mais n'interrompt PLUS la restauration du reste ni celle des avatars (elle l'arrêtait net avant).
      result.settingsFailed = [];
      Object.entries(profile.settings).sort((a, b) => a[1].length - b[1].length).forEach(([key, value]) => {
        if (before[key] === value) return;
        try { storage.setItem(key, value); result.settingsChanged += 1; }
        catch (error) { result.settingsFailed.push(key); console.error("Réglage non restauré (stockage plein ?) :", key, error); }
      });
      if (mirror) {
        Object.keys(before).forEach((key) => {
          if (!(key in profile.settings)) { storage.removeItem(key); result.settingsChanged += 1; }
        });
      }
      await applySounds(profile, mirror, result); // V34.14 : isolée (ne lève jamais) ; AVANT les retours anticipés ci-dessous
      const store = getStore();
      if (!store) return result;
      let local = [];
      try { local = await store.listPresets(); } catch (error) { return result; }
      const localById = new Map(local.map((preset) => [preset.id, preset]));
      for (const preset of profile.presets) {
        const existing = localById.get(preset.id);
        if (existing && (existing.updatedAt || 0) >= (preset.updatedAt || 0)) continue;
        try {
          await store.savePreset({ ...preset, originals: existing ? existing.originals : {}, createdAt: preset.createdAt || (existing && existing.createdAt) });
          result.presetsSaved += 1;
        } catch (error) { console.error("Preset ignoré:", error); }
      }
      if (mirror && profile.presetsComplete) {
        const keep = new Set(profile.presets.map((preset) => preset.id));
        for (const preset of local) {
          if (keep.has(preset.id)) continue;
          try { await store.deletePreset(preset.id); result.presetsDeleted += 1; } catch (error) { console.error("Preset non supprimé:", error); }
        }
      }
      return result;
    }
    async function applySounds(profile, mirror, result) {
      result.soundsChanged = 0;
      const soundStore = env.getSoundStore ? env.getSoundStore() : null;
      if (!soundStore || !profile.roomSounds) return;
      try {
        const local = cleanSounds(await soundStore.readAll());
        const next = { ...local };
        SOUND_KINDS.forEach((kind) => {
          const wanted = profile.roomSounds[kind];
          if (mirror ? wanted !== local[kind] : (!local[kind] && wanted)) next[kind] = wanted;
        });
        const changed = SOUND_KINDS.filter((kind) => next[kind] !== local[kind]);
        if (!changed.length) return;
        await soundStore.writeAll(next);
        result.soundsChanged = changed.length;
      } catch (error) { console.error("Sons de salle non restaurés:", error); }
    }

    // Écrire ne doit JAMAIS faire perdre de réglages : ce navigateur (autre adresse, stockage vidé, autre profil
    // Chrome) peut en connaître moins que le fichier. On part donc du contenu local et on y ajoute ce que le fichier
    // contient en plus, sauf ce qui a été supprimé volontairement ici. En cas de conflit, la valeur locale gagne
    // pour les réglages et la version la plus récente gagne pour un preset.
    // Renvoie { payload, addedSettings, addedPresets } ; payload est le texte du fichier d'origine fusionné.
    function mergeForPush(payload, fileText) {
      const file = fileText && String(fileText).trim() ? parse(fileText) : null;
      if (!file) return { payload, addedSettings: [], addedPresets: [] };
      const meta = readMeta();
      const goneKeys = new Set(meta.removedKeys);
      const gonePresets = new Set(meta.removedPresets);
      const settings = { ...payload.settings };
      const addedSettings = [];
      Object.entries(file.settings).forEach(([key, value]) => {
        if (!(key in settings) && !goneKeys.has(key)) { settings[key] = value; addedSettings.push(key); }
      });
      const byId = new Map(payload.presets.map((preset) => [preset.id, preset]));
      const addedPresets = [];
      file.presets.forEach((preset) => {
        if (gonePresets.has(preset.id)) return;
        const mine = byId.get(preset.id);
        if (!mine) { byId.set(preset.id, { ...preset, originals: {} }); addedPresets.push(preset.id); return; }
        if ((preset.updatedAt || 0) > (mine.updatedAt || 0)) { byId.set(preset.id, { ...preset, originals: {} }); addedPresets.push(preset.id); }
      });
      // V34.14 : sons de salle. Le local gagne ; un son que le fichier a en plus est gardé, sauf « son d'origine » choisi ici.
      let roomSounds = payload.roomSounds;
      if (file.roomSounds) {
        const goneSounds = new Set(meta.removedSounds);
        const mine = roomSounds ? { ...roomSounds } : { join: "", leave: "", notify: "" };
        SOUND_KINDS.forEach((kind) => { if (!mine[kind] && file.roomSounds[kind] && !goneSounds.has(kind)) mine[kind] = file.roomSounds[kind]; });
        roomSounds = mine;
      }
      return { payload: { ...payload, settings, presets: withoutGhosts(Array.from(byId.values())), ...(roomSounds ? { roomSounds } : {}) }, addedSettings, addedPresets };
    }

    // Décide quoi faire au démarrage : "pull" (le fichier est plus récent ou première liaison),
    // "push" (le local est plus récent ou différent), "same".
    function decide(profile) {
      const meta = readMeta();
      if (!meta.linked || profile.updatedAt > meta.updatedAt) return "pull";
      if (meta.updatedAt > profile.updatedAt) return "push";
      return sameSettings(collectSettings(), profile.settings) ? "same" : "push";
    }

    return { isSyncKey, collectSettings, readMeta, writeMeta, touch, validPreset, readLocalPresets, readLocalSounds, noteSoundRemoved, unnoteSound, buildPayload, parse, sameSettings, apply, decide, mergeForPush, noteRemovedKeys, unnoteKey, notePresetRemoved, unnotePreset, clearRemoved };
  }

  // ---------- Couche navigateur ----------
  function createBrowserSync(win) {
    const doc = win.document;
    const core = createCore({ storage: win.localStorage, getAvatarStore: () => win.AvatarStore || null, getSoundStore: () => win.RoomSoundsStore || null, sanitizeSounds: win.RoomSounds ? win.RoomSounds.sanitize : undefined });
    const supported = typeof win.showOpenFilePicker === "function" && typeof win.showSaveFilePicker === "function" && Boolean(win.indexedDB);
    // Firefox / Safari : pas d'accès continu à un fichier. Mode « manuel » : téléchargement et import.
    const state = { mode: supported ? "starting" : "manual", handle: null, fileName: "", lastSaved: 0, lastBytes: 0, unsaved: false, message: "" };
    let applying = false;
    let saving = false;
    let saveQueued = false;
    let saveTimer = null;
    let presetState = null;
    let presetsDirty = true;
    let bannerDismissed = false;
    // V35.6 : le navigateur a déjà refusé l'écriture pour le handle mémorisé. Dans ce cas,
    // requestPermission ne réaffiche pas la demande : il faut repasser par showSaveFilePicker.
    let writeDenied = false;
    try { bannerDismissed = win.sessionStorage.getItem("wrtc-sync-banner-dismissed") === "1"; } catch (error) { /* ignoré */ }
    // V35.1 : le dossier Documents peut être protégé par le Contrôle des dossiers de Windows. Le sélecteur
    // rend alors le fichier en lecture seule : on importe quand même les réglages et on l'annonce clairement.
    let readOnlyNotice = "";
    try {
      readOnlyNotice = win.sessionStorage.getItem(READONLY_NOTICE_KEY) || "";
      if (readOnlyNotice) win.sessionStorage.removeItem(READONLY_NOTICE_KEY);
    } catch (error) { /* ignoré */ }

    // --- IndexedDB : mémorise la référence du fichier choisi (propre à cette adresse de site) ---
    function openDb() {
      return new Promise((resolve, reject) => {
        const request = win.indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(DB_STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    async function idb(mode, action) {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, mode);
        const request = action(tx.objectStore(DB_STORE));
        tx.oncomplete = () => { db.close(); resolve(request ? request.result : undefined); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
    }
    const loadHandle = () => idb("readonly", (store) => store.get("file")).catch(() => null);
    const saveHandle = (handle) => idb("readwrite", (store) => store.put(handle, "file")).catch(() => {});
    const forgetHandle = () => idb("readwrite", (store) => store.delete("file")).catch(() => {});

    // --- Interface ---
    const listeners = new Set();
    function baseStateText() {
      const when = state.lastSaved ? new Date(state.lastSaved).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
      if (state.mode === "manual") return `Mode manuel (Firefox/téléphone) : « Créer » télécharge ton fichier de réglages ; pour tout recharger, glisse-le dans la page. Pas de sauvegarde automatique.${state.lastSaved ? ` Dernier téléchargement : ${when}.` : ""}${state.message ? ` ${state.message}` : ""}`;
      if (state.mode === "unsupported") return "Sauvegarde fichier indisponible dans ce navigateur.";
      if (state.mode === "unlinked") return "Aucun fichier relié.";
      const unsaved = state.unsaved ? " Modifications NON sauvegardées dans le fichier." : "";
      if (state.mode === "needs-permission") return (state.message || (writeDenied ? `« ${state.fileName} » : choisis le fichier en écriture.` : `« ${state.fileName} » à réactiver : clique sur la page.`)) + unsaved;
      if (state.mode === "error") return (state.message || "Fichier de réglages inutilisable.") + unsaved;
      if (state.mode === "active") {
        const size = state.lastBytes ? ` · ${state.lastBytes < 1048576 ? `${Math.max(1, Math.round(state.lastBytes / 1024))} Ko` : `${(state.lastBytes / 1048576).toFixed(1)} Mo`} écrits et relus` : "";
        return `Sauvegardé : « ${state.fileName} »${when ? ` · ${when}` : ""}${size}${state.message ? ` · ${state.message}` : ""}`;
      }
      return "Recherche du fichier…";
    }
    function stateText() {
      // V35.10 : état de la copie de sécurité écrite par le serveur local de ce PC.
      return baseStateText();
    }
    function notify() {
      refreshPanel();
      refreshBanner();
      listeners.forEach((listener) => { try { listener(state); } catch (error) { /* ignoré */ } });
    }
    function refreshPanel() {
      const status = doc.getElementById("profile-sync-state");
      if (status) status.textContent = stateText();
      const linked = state.mode === "active" || state.mode === "needs-permission" || state.mode === "error";
      const unlink = doc.getElementById("profile-unlink");
      const now = doc.getElementById("profile-sync-now");
      const link = doc.getElementById("profile-link");
      const create = doc.getElementById("profile-create");
      const authorize = doc.getElementById("profile-authorize");
      if (unlink) unlink.hidden = !linked;
      if (now) { now.hidden = state.mode !== "active" && state.mode !== "manual"; now.textContent = state.mode === "manual" ? "Télécharger" : "Sauvegarder"; }
      if (authorize) {
        // V35.6 : bouton permanent, même après « Plus tard ». Le libellé bascule vers le
        // sélecteur d'enregistrement quand le navigateur a mémorisé un refus.
        const needsWrite = state.mode === "needs-permission" || Boolean(readOnlyNotice);
        authorize.hidden = !needsWrite;
        authorize.textContent = writeDenied ? "Choisir en écriture" : "Activer la sauvegarde";
      }
      [link, create].forEach((button) => { if (button) button.disabled = state.mode === "unsupported"; });
    }

    let banner = null;
    function ensureBanner() {
      if (banner || !doc.body) return banner;
      const style = doc.createElement("style");
      style.textContent = `
        .profile-sync-banner{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;max-width:min(560px,calc(100vw - 24px));
          background:#1f2430;color:#f1f3f8;border:1px solid #4b5568;border-radius:12px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.45);
          font:14px/1.4 system-ui,sans-serif}
        .profile-sync-banner[hidden]{display:none}
        .profile-sync-banner p{margin:0 0 10px}
        .profile-sync-banner p.profile-sync-note{color:#ffd27a;font-size:13px}
        .profile-sync-banner .profile-sync-actions{display:flex;flex-wrap:wrap;gap:8px}
        .profile-sync-banner button{font:inherit;cursor:pointer;border-radius:8px;border:1px solid #5b6578;background:#2c3342;color:inherit;padding:6px 12px}
        .profile-sync-banner button.primary{background:#3b6fe0;border-color:#3b6fe0}`;
      doc.head.append(style);
      banner = doc.createElement("div");
      banner.className = "profile-sync-banner";
      banner.setAttribute("role", "status");
      banner.hidden = true;
      doc.body.append(banner);
      return banner;
    }
    function bannerButton(label, handler, primary) {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = label;
      if (primary) button.className = "primary";
      button.addEventListener("click", handler);
      return button;
    }
    function notSavingMessage(name) {
      return `Ton profil est chargé depuis « ${name} ». La sauvegarde automatique n'est pas encore activée : clique sur « Activer la sauvegarde » (tes futurs changements seront alors enregistrés dans ce fichier).`;
    }
    function writeDeniedMessage() {
      const name = state.fileName || FILE_NAME;
      return `Écriture bloquée pour « ${name} » : rien n’est sauvegardé. Clique sur « Créer mon fichier » et choisis un NOUVEAU nom.`;
    }
    function appendWriteChoice(actions) {
      // V35.7 : les deux boutons restent toujours disponibles. Un « denied » peut venir d'une demande masquée ou abandonnée
      // et non d'un vrai refus mémorisé : « Autoriser l’écriture » doit toujours pouvoir réessayer.
      actions.append(
        bannerButton("Activer la sauvegarde", () => reactivate().catch(reportError), !writeDenied),
        bannerButton("Choisir en écriture", () => relinkForWrite().catch(reportError), writeDenied),
      );
    }
    function refreshBanner() {
      if (!ensureBanner()) return;
      // V35.5 : un fichier sélectionné sans autorisation d'écriture reste affiché avec un bouton
      // explicite « Autoriser l'écriture ». Une erreur d'écriture reste visible elle aussi.
      const localPrompt = state.mode === "unlinked" || state.mode === "needs-permission";
      const manualPrompt = state.mode === "manual";
      const visible = Boolean(readOnlyNotice) || state.mode === "error" || (!bannerDismissed && (localPrompt || manualPrompt));
      banner.hidden = !visible;
      // V35.22 : pas de popup pour l'écriture, la demande du navigateur part au prochain clic ou à la prochaine touche.
      // Le bandeau ne reste que si le navigateur a refusé (il ne redemandera plus).
      if (state.handle && !writeDenied && (state.mode === "needs-permission" || (readOnlyNotice && state.mode !== "error"))) {
        banner.hidden = true;
        armGesture();
        return;
      }
      if (!visible) return;
      banner.textContent = "";
      const text = doc.createElement("p");
      const actions = doc.createElement("div");
      actions.className = "profile-sync-actions";
      const noteText = readOnlyNotice || (state.mode === "active" ? state.message : "");
      const note = noteText ? doc.createElement("p") : null;
      if (note) {
        note.className = "profile-sync-note";
        note.textContent = noteText;
      }
      if (readOnlyNotice) {
        // V35.1/V35.5 : les données sont déjà importées ; on ne dit plus « relie ton fichier » comme si rien n'avait marché.
        // V35.6 : si l'écriture a été refusée, « Choisir en écriture » remplace la demande qui ne s'affiche plus.
        text.textContent = "Profil importé, mais le fichier est en lecture seule.";
        if (state.handle) appendWriteChoice(actions);
        actions.append(
          bannerButton("Choisir un autre fichier", () => linkExisting().catch(reportError), !state.handle),
          bannerButton("Créer mon fichier", () => createNew().catch(reportError)),
        );
      } else if (state.mode === "unlinked") {
        text.textContent = "Relie ton fichier de réglages pour retrouver tes réglages.";
        actions.append(
          bannerButton("Retrouver mon fichier", () => linkExisting().catch(reportError), true),
          bannerButton("Créer mon fichier", () => createNew().catch(reportError)),
        );
      } else if (state.mode === "manual") {
        text.textContent = "Sauvegarde manuelle : importe ton fichier de réglages ou télécharge-le.";
        actions.append(
          bannerButton("Importer un fichier", () => importProfile().catch(reportError), true),
          bannerButton("Télécharger mon profil", () => downloadProfile().catch(reportError)),
        );
      } else if (state.mode === "error") {
        text.textContent = state.message || "Fichier de réglages inutilisable.";
        actions.append(
          bannerButton("Choisir un autre fichier", () => linkExisting().catch(reportError), true),
          bannerButton("Créer mon fichier", () => createNew().catch(reportError)),
        );
      } else {
        text.textContent = state.message || (writeDenied ? writeDeniedMessage() : notSavingMessage(state.fileName));
        appendWriteChoice(actions);
      }
      if (state.mode !== "error") {
        actions.append(bannerButton("Plus tard", () => {
          bannerDismissed = true;
          readOnlyNotice = "";
          state.message = "";
          try { win.sessionStorage.setItem("wrtc-sync-banner-dismissed", "1"); } catch (error) { /* ignoré */ }
          refreshBanner();
        }));
      }
      banner.append(text);
      if (note) banner.append(note);
      banner.append(actions);
    }
    function reportError(error) {
      if (error && error.name === "AbortError") return; // l'utilisateur a fermé la fenêtre de choix
      state.message = `Erreur : ${error && error.message ? error.message : error}`;
      notify();
    }

    // --- Écriture ---
    async function saveNow() {
      if (state.mode !== "active" || !state.handle) return false;
      if (saving) { saveQueued = true; return false; }
      saving = true;
      try {
        // Les avatars sont TOUJOURS relus dans la base avant d'écrire : la fenêtre « Reactive image » les modifie
        // sans passer par cette page, donc un cache (ou un indicateur « modifié ») serait périmé.
        const fresh = await core.readLocalPresets();
        if (fresh.complete || !presetState) presetState = fresh; // lecture ratée : on garde la dernière bonne, on n'écrase pas avec du vide
        presetState = { ...presetState, sounds: fresh.sounds }; // V34.14 : les sons sont toujours relus
        presetsDirty = false;
        let payload = core.buildPayload(presetState);
        // Fusion avec le fichier actuel (voir mergeForPush) : une sauvegarde ne retire plus rien par accident.
        // Si le fichier est illisible, on n'écrit PAS par-dessus : mieux vaut ne pas sauvegarder que perdre ses réglages.
        let existingText = "";
        try { existingText = await (await state.handle.getFile()).text(); } catch (error) { throw new Error("lecture du fichier avant sauvegarde impossible"); }
        if (existingText.trim() && !core.parse(existingText)) {
          state.mode = "error";
          state.message = `« ${state.fileName} » n'est plus un fichier de réglages de l'application : il n'est pas modifié. Choisis un autre fichier.`;
          notify();
          return false;
        }
        const merged = core.mergeForPush(payload, existingText);
        payload = merged.payload;
        const json = JSON.stringify(payload);
        const expectedBytes = new win.Blob([json]).size;
        const writable = await state.handle.createWritable(); // écriture atomique : le fichier n'est remplacé qu'à la fermeture
        await writable.write(json);
        await writable.close();
        // V35.7 : on relit la taille du fichier. Si le disque (ou un programme) a ignoré l'écriture, l'erreur est visible au lieu d'un faux « Sauvegardé ».
        const written = await state.handle.getFile();
        if (written.size !== expectedBytes) throw new Error(`fichier relu : ${written.size} octets au lieu de ${expectedBytes}`);
        state.lastBytes = expectedBytes;
        state.unsaved = false;
        core.clearRemoved();
        // Ce que le fichier avait en plus est maintenant aussi dans le fichier fusionné : on le reprend ici.
        if (merged.addedSettings.length || merged.addedPresets.length) {
          applying = true;
          try { await core.apply(core.parse(JSON.stringify(payload)), { mirror: false }); } finally { applying = false; }
          announceApplied();
        }
        state.lastSaved = Date.now();
        state.message = "";
        core.writeMeta({ linked: true, fileName: state.fileName });
        notify();
        return true;
      } catch (error) {
        console.error("Sauvegarde du profil impossible:", error);
        let permission = "denied";
        try { permission = await state.handle.queryPermission({ mode: "readwrite" }); } catch (e) { /* ignoré */ }
        if (permission !== "granted") {
          state.mode = "needs-permission";
          writeDenied = permission === "denied";
          state.message = writeDenied
            ? writeDeniedMessage()
            : "Le navigateur n’a plus l’autorisation d’écrire dans ce fichier. Clique sur « Autoriser l’écriture » ou sur « Choisir en écriture ».";
          if (!writeDenied) armGesture();
        } else {
          state.mode = "error";
          const detail = error && (error.name || error.message) ? ` (${[error.name, error.message].filter(Boolean).join(" : ")})` : "";
          state.message = `Sauvegarde impossible dans « ${state.fileName} »${detail} : Windows ou un autre programme bloque peut-être l’écriture. Si le fichier est dans Documents, autorise ton navigateur dans « Accès contrôlé aux dossiers » (Sécurité Windows), ou choisis « Créer mon fichier » pour un fichier dans Téléchargements. En attendant, « Télécharger une copie » garde tes réglages.`;
        }
        notify();
        return false;
      } finally {
        saving = false;
        if (saveQueued) { saveQueued = false; scheduleSave(); }
      }
    }
    function scheduleSave(delay = SAVE_DELAY_MS) {
      if (saveTimer) win.clearTimeout(saveTimer);
      // V35.10 : la copie locale est écrite même sans autorisation d'écriture du navigateur.
      saveTimer = win.setTimeout(() => { saveTimer = null; if (state.mode === "active") saveNow(); }, delay);
    }
    // Au démarrage, l'appli écrit elle-même des valeurs par défaut (liste des micros, mises en page…). Comptées comme des modifications,
    // elles rendaient le local « plus récent » que le fichier : le fichier était alors écrasé par ces valeurs par défaut au lieu d'être chargé.
    // On ne compte donc que ce qui se passe après le premier geste de la personne (ou une fois le fichier lu).
    let startupQuiet = true;
    const endStartupQuiet = () => { startupQuiet = false; };
    function onLocalChange(presetsChanged) {
      if (applying) return;
      if (startupQuiet) return;
      core.touch();
      if (presetsChanged) presetsDirty = true;
      if (state.mode === "needs-permission" || state.mode === "error") { state.unsaved = true; refreshPanel(); } // V35.7 : rien n'est écrit tant que l'écriture n'est pas accordée
      scheduleSave();
    }

    // --- Lecture / réconciliation ---
    function inCall() {
      const screen = doc.getElementById("call-screen");
      return Boolean(screen && !screen.classList.contains("hidden"));
    }
    // Prévient le client que des presets / réglages viennent d'être écrits (il relit sa liste en mémoire,
    // utile quand le rechargement qui suit est sauté par le garde-fou anti-boucle).
    function announceApplied() {
      try { win.dispatchEvent(new win.CustomEvent("wrtc-profile-applied")); } catch (error) { /* ignoré */ }
    }
    // force=true : action volontaire de la personne (import, choix du fichier) : on recharge toujours, sinon les réglages
    // restés en mémoire dans la page ré-écrivaient aussitôt leurs anciennes valeurs par-dessus celles importées.
    function reloadOnce(force) {
      try {
        const last = Number(win.sessionStorage.getItem("wrtc-sync-reload-at") || 0);
        if (!force && Date.now() - last < 15000) return; // garde-fou anti-boucle (chargements automatiques)
        win.sessionStorage.setItem("wrtc-sync-reload-at", String(Date.now()));
      } catch (error) { /* ignoré */ }
      win.location.reload();
    }
    let linkingNow = false; // vrai pendant « Retrouver mon fichier » : action volontaire, rechargement forcé
    // V35.9 : { readOnly: true } charge le fichier SANS avoir l'autorisation d'écrire (le chargement ne dépend plus de la sauvegarde).
    async function syncFromFile({ readOnly = false } = {}) {
      if (!readOnly) {
        state.mode = "active";
        writeDenied = false;
        clearReadOnlyNotice(); // l'écriture est autorisée : l'ancien avertissement de lecture seule n'est plus vrai
      }
      state.fileName = state.handle.name;
      const file = await state.handle.getFile();
      const text = await file.text();
      if (!text.trim()) { // fichier vide (tout juste créé) : on y écrit le profil local
        if (readOnly) return;
        core.writeMeta({ linked: true, fileName: state.fileName });
        presetsDirty = true;
        await saveNow();
        return;
      }
      const profile = core.parse(text);
      if (!profile) {
        state.mode = "error";
        state.message = `« ${state.fileName} » n'est pas un fichier de réglages de l'application : il n'est pas modifié. Choisis un autre fichier.`;
        notify();
        return;
      }
      const action = core.decide(profile);
      if (action === "pull") {
        if (inCall()) {
          state.message = "Le fichier est plus récent : il sera appliqué à ta prochaine ouverture (tu es en appel).";
          notify();
          return;
        }
        applying = true;
        let result;
        // mirror: false : charger le fichier n'efface jamais rien ici (un fichier appauvri ne peut pas appauvrir ce navigateur).
        try { result = await core.apply(profile, { mirror: false }); } finally { applying = false; }
        const extras = !core.sameSettings(core.collectSettings(), profile.settings);
        core.writeMeta({ linked: true, fileName: state.fileName, updatedAt: extras ? Math.max(Date.now(), profile.updatedAt + 1) : profile.updatedAt });
        presetsDirty = true;
        if (!readOnly && (extras || result.presetsSaved)) await saveNow(); // renvoie au fichier ce qui n'y était pas (fusion)
        state.message = result.settingsChanged || result.presetsSaved || result.presetsDeleted ? "Réglages du fichier appliqués." : "";
        if (profile.degraded) state.message = `${state.message} ${profile.degraded} avatar(s) du fichier étaient illisibles et ont été ignorés ou incomplets.`.trim();
        notify();
        if (result.settingsChanged || result.presetsSaved || result.presetsDeleted) { announceApplied(); if (!inCall()) reloadOnce(linkingNow); }
      } else if (action === "push") {
        presetsDirty = true;
        if (!readOnly) await saveNow();
        else notify();
      } else {
        core.writeMeta({ linked: true, fileName: state.fileName });
        notify();
      }
    }

    // --- Autorisation (un geste de l'utilisateur est exigé après un redémarrage du navigateur) ---
    let gestureArmed = false;
    function armGesture() {
      if (gestureArmed) return;
      gestureArmed = true;
      const handler = (event) => {
        // Les boutons du bandeau et du panneau demandent eux-mêmes la permission : ne pas la
        // demander deux fois dans le même clic (la deuxième demande n'aurait plus de geste).
        const target = event && event.target;
        const action = target && typeof target.closest === "function" && target.closest("#profile-link, #profile-create, #profile-authorize, #profile-unlink, #profile-sync-now, .profile-sync-banner");
        doc.removeEventListener("click", handler, true);
        doc.removeEventListener("keydown", handler, true);
        gestureArmed = false;
        if (action) return;
        askAllPermissions().catch(reportError);
      };
      doc.addEventListener("click", handler, true);
      doc.addEventListener("keydown", handler, true);
    }
    function clearReadOnlyNotice() {
      readOnlyNotice = "";
      try { win.sessionStorage.removeItem(READONLY_NOTICE_KEY); } catch (error) { /* ignoré */ }
    }
    // Session 15 : TOUTES les autorisations sont demandées d'un seul coup, au premier clic de la visite
    // (accès en écriture au fichier de sauvegarde + stockage durable), au lieu d'une demande au chargement
    // puis une autre au premier clic. Les deux demandes partent dans le même geste, sans attente entre elles.
    let persistAsked = false;
    // V35.7 : le stockage durable est demandé APRÈS la demande d'écriture, jamais en même temps (deux demandes
    // simultanées pouvaient masquer la première, qui revenait « denied » et était prise pour un refus mémorisé).
    async function askPersistOnce() {
      const storage = win.navigator && win.navigator.storage;
      if (persistAsked || !storage || typeof storage.persist !== "function") return;
      persistAsked = true;
      try { await storage.persist(); } catch (error) { /* ignoré */ }
    }
    async function askAllPermissions() {
      // V35.6 : un refus mémorisé ne redéclenche pas la demande automatique (le bouton « Autoriser l’écriture » peut toujours réessayer).
      const askFile = Boolean(state.handle) && (state.mode === "needs-permission" || Boolean(readOnlyNotice)) && !writeDenied;
      if (!askFile) { await askPersistOnce(); return; }
      let permission = "denied";
      try {
        permission = await state.handle.requestPermission({ mode: "readwrite" });
      } catch (error) {
        state.mode = "needs-permission";
        state.message = `Autorisation d’écriture impossible : ${error && error.message ? error.message : error}. Clique sur « Autoriser l’écriture » ou sur « Choisir en écriture ».`;
        armGesture();
        notify();
        return;
      }
      if (permission !== "granted") {
        state.mode = "needs-permission";
        writeDenied = permission === "denied";
        state.message = writeDenied
          ? writeDeniedMessage()
          : "Pas encore autorisé : rien n’est sauvegardé pour l’instant. Clique dans la page ou sur « Activer la sauvegarde ».";
        if (!writeDenied) armGesture();
        notify();
        return;
      }
      writeDenied = false;
      clearReadOnlyNotice();
      state.message = "";
      await syncFromFile();
      notify();
      askPersistOnce();
    }
    async function armPermissionGesture() {
      const storage = win.navigator && win.navigator.storage;
      let persisted = true;
      if (storage && typeof storage.persist === "function") {
        persisted = false;
        try { persisted = typeof storage.persisted === "function" ? await storage.persisted() : false; } catch (error) { /* ignoré */ }
      }
      if (persisted) persistAsked = true;
      if (writeDenied) return; // un refus mémorisé ne redemande rien : le bandeau propose le sélecteur d'écriture
      if (state.mode === "needs-permission" || !persisted) armGesture();
    }
    async function reactivate() {
      if (!state.handle) { await relinkForWrite(); return; }
      let permission = "denied";
      try {
        permission = await state.handle.requestPermission({ mode: "readwrite" });
      } catch (error) {
        state.mode = "needs-permission";
        state.message = `Autorisation d’écriture impossible : ${error && error.message ? error.message : error}. Clique sur « Choisir en écriture » pour repasser par le sélecteur du navigateur.`;
        notify();
        return;
      }
      if (permission !== "granted") {
        state.mode = "needs-permission";
        writeDenied = permission === "denied";
        state.message = writeDenied
          ? writeDeniedMessage()
          : "Pas encore autorisé : rien n’est sauvegardé pour l’instant. Clique dans la page ou sur « Activer la sauvegarde ».";
        if (!writeDenied) armGesture();
        notify();
        return;
      }
      writeDenied = false;
      clearReadOnlyNotice();
      state.message = "";
      await syncFromFile();
      notify();
    }
    // V35.6 : recours quand requestPermission ne réaffiche plus la demande (souvent après un
    // refus mémorisé par Opera GX). Le sélecteur d'enregistrement accorde l'écriture dans le
    // même geste. Le fichier existant n'est pas vidé : adoptHandle le relit avant d'écrire.
    async function relinkForWrite() {
      if (typeof win.showSaveFilePicker !== "function") {
        state.mode = "needs-permission";
        state.message = "Ce navigateur ne propose pas le sélecteur d’écriture. Utilise Chrome ou Edge pour la sauvegarde automatique, ou « Créer mon fichier » dans Téléchargements.";
        notify();
        return;
      }
      let handle;
      try {
        handle = await win.showSaveFilePicker({
          id: PICKER_ID,
          suggestedName: state.fileName || FILE_NAME,
          startIn: "documents",
          types: FILE_TYPES,
        });
      } catch (error) {
        if (error && error.name === "AbortError") return;
        state.mode = "needs-permission";
        state.message = `Le navigateur n’a pas ouvert le sélecteur d’écriture (${error && error.name ? error.name : "erreur"}). Vérifie « Modification de fichiers » dans les réglages du site, ou utilise Chrome/Edge.`;
        notify();
        return;
      }
      writeDenied = false;
      // V35.20 : la demande d'écriture du navigateur suit aussitôt celle de lecture, sans bouton intermédiaire.
      try { await handle.requestPermission({ mode: "readwrite" }); } catch (error) { console.warn("Écriture non demandée :", error); }
      await adoptHandle(handle, { created: false });
    }

    // Repli explicite : les réglages sont importés, mais le fichier ne sera pas modifié.
    // Le bandeau garde un bouton « Autoriser l'écriture » pour réessayer après un clic.
    async function importReadOnly() {
      if (!state.handle) return;
      const name = state.fileName || state.handle.name;
      readOnlyNotice = `Profil importé, mais « ${name} » est en lecture seule : la sauvegarde automatique est désactivée. Autorise l’écriture dans le navigateur, choisis un autre fichier ou déplace-le dans un dossier non protégé (par exemple Téléchargements).`;
      try { win.sessionStorage.setItem(READONLY_NOTICE_KEY, readOnlyNotice); } catch (error) { /* ignoré */ }
      await importProfile(await state.handle.getFile());
    }

    // --- Mode manuel (navigateurs sans accès continu aux fichiers, ex. Firefox) ---
    async function downloadProfile() {
      presetState = await core.readLocalPresets();
      presetsDirty = false;
      core.touch();
      const payload = core.buildPayload(presetState);
      const blob = new win.Blob([JSON.stringify(payload)], { type: "application/json" });
      const url = win.URL.createObjectURL(blob);
      const link = doc.createElement("a");
      link.href = url;
      link.download = FILE_NAME;
      link.style.display = "none";
      doc.body.append(link); // Firefox exige que le lien soit dans la page
      link.click();
      win.setTimeout(() => { link.remove(); win.URL.revokeObjectURL(url); }, 4000);
      if (state.mode === "manual") { state.lastSaved = Date.now(); state.message = ""; core.writeMeta({ linked: false }); } // V35.7 : en mode fichier, la copie ne délie pas le profil
      else { state.message = "Copie téléchargée dans Téléchargements (le fichier relié n'a pas changé)."; }
      notify();
    }
    function pickFileManually() {
      return new Promise((resolve) => {
        const input = doc.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.style.display = "none";
        let settled = false;
        const finish = (file) => { if (settled) return; settled = true; input.remove(); resolve(file); };
        input.addEventListener("change", () => finish(input.files && input.files[0] ? input.files[0] : null));
        input.addEventListener("cancel", () => finish(null));
        doc.body.append(input);
        input.click();
      });
    }
    async function importProfile(droppedFile) {
      const file = droppedFile || await pickFileManually();
      if (!file) return;
      const profile = core.parse(await file.text());
      if (!profile) {
        state.message = `« ${file.name} » n'est pas un fichier de réglages de l'application : rien n'a été modifié.`;
        notify();
        return;
      }
      applying = true;
      let result;
      try { result = await core.apply(profile, { mirror: false }); } finally { applying = false; }
      // L'import est un choix explicite : il doit l'emporter sur le fichier relié (souvent plus ancien). Avant, `linked: false` faisait
      // recharger ce vieux fichier au démarrage suivant, qui ré-écrasait micro, réglages Reactive et avatar actif tout juste importés.
      // On garde donc la liaison et on date l'import « maintenant » : au redémarrage c'est le local qui est poussé dans le fichier.
      const hadFile = Boolean(state.handle);
      core.writeMeta({ linked: hadFile ? core.readMeta().linked : false, updatedAt: Math.max(Date.now(), profile.updatedAt + 1) });
      presetsDirty = true;
      const skipped = profile.degraded ? ` ${profile.degraded} avatar(s) du fichier étaient illisibles et ont été ignorés ou incomplets.` : "";
      state.message = (result.settingsChanged || result.presetsSaved ? "Réglages du fichier appliqués." : "Fichier lu : rien à changer.") + skipped;
      notify();
      if (result.settingsChanged || result.presetsSaved) {
        announceApplied();
        // V35.2 : un import pendant un appel ne doit pas recharger la page (cela coupe la communication).
        // Les données sont déjà écrites ; le client relit les avatars via announceApplied. Le reste sera
        // visible au prochain chargement, après l'appel.
        if (inCall()) {
          state.message = "Profil importé : pseudo et périphériques appliqués, le reste après l'appel. Comme prévu, tu n'as pas été déconnecté.";
          notify();
        } else {
          reloadOnce(true);
        }
      }
    }

    // V35.5 : « Ouvrir » ne rend le fichier que lisible. On ne demande plus l'écriture après le
    // sélecteur (le geste utilisateur est déjà consommé) : on garde le handle, on passe en
    // « needs-permission » et le bandeau demande l'écriture dans un clic séparé.
    // Le sélecteur consomme le clic : la 2e demande (édition) exige un nouveau clic, proposé tout de suite au centre.
    // V35.26 : plus de fenêtre du site ; la demande du navigateur part au prochain clic ou à la prochaine touche.
    function showEditPrompt() {
      if (!writeDenied) armGesture();
    }
    async function queryWritePermission(handle) {
      try { return await handle.queryPermission({ mode: "readwrite" }); } catch (error) { return "prompt"; }
    }
    async function adoptHandle(handle, { created = false } = {}) {
      state.handle = handle;
      state.fileName = handle.name;
      // V35.12 : l'écriture est demandée dès le choix du fichier, avant tout autre travail (le clic est encore récent).
      let permission = await queryWritePermission(handle);
      if (permission === "prompt" && typeof handle.requestPermission === "function") {
        try { permission = await handle.requestPermission({ mode: "readwrite" }); } catch (error) { permission = "prompt"; } // le bouton « Activer la sauvegarde » prend le relais
      }
      await saveHandle(handle);
      core.writeMeta({ linked: created, fileName: handle.name });
      writeDenied = permission === "denied";
      if (permission !== "granted") {
        state.mode = "needs-permission";
        // V35.9 : le profil est CHARGÉ tout de suite (lecture), sans attendre l'autorisation d'écrire. La sauvegarde automatique est un second temps, optionnel.
        let loaded = false;
        if (!created) {
          linkingNow = true;
          try { await syncFromFile({ readOnly: true }); loaded = true; } catch (error) { console.error("Lecture du profil impossible:", error); } finally { linkingNow = false; }
        }
        state.mode = state.mode === "error" ? "error" : "needs-permission";
        if (state.mode === "needs-permission") state.message = loaded ? notSavingMessage(handle.name) : (created ? `« ${handle.name} » est prêt. Clique sur « Activer la sauvegarde » pour y enregistrer tes réglages.` : writeDenied ? writeDeniedMessage() : notSavingMessage(handle.name));
        notify();
        if (!writeDenied) { armGesture(); showEditPrompt(); }
        return false;
      }
      writeDenied = false;
      clearReadOnlyNotice();
      state.message = "";
      if (created) {
        state.mode = "active";
        core.touch();
        presetsDirty = true;
        await saveNow();
        notify();
        return true;
      }
      linkingNow = true;
      try { await syncFromFile(); } finally { linkingNow = false; }
      notify();
      return true;
    }

    // --- Actions de l'utilisateur ---
    async function linkExisting() {
      if (state.mode === "manual") return importProfile();
      // V35.5 : le fichier de l'utilisateur est dans Documents. Le sélecteur s'ouvre là ; s'il est
      // protégé, le bandeau propose « Créer mon fichier » (Téléchargements) comme repli.
      // V35.9 : fenêtre « Ouvrir » normale (plus de fenêtre « Enregistrer sous » déroutante). Le profil se charge tout de suite ;
      // l'écriture (sauvegarde automatique) est proposée ensuite par un bouton « Activer la sauvegarde ».
      const [handle] = await win.showOpenFilePicker({ id: PICKER_ID, startIn: "documents", types: FILE_TYPES, multiple: false });
      await adoptHandle(handle, { created: false });
    }
    async function createNew() {
      if (state.mode === "manual") return downloadProfile();
      const handle = await win.showSaveFilePicker({ id: PICKER_ID, suggestedName: FILE_NAME, startIn: "downloads", types: FILE_TYPES });
      await adoptHandle(handle, { created: true });
    }
    async function unlink() {
      await forgetHandle();
      state.handle = null;
      state.mode = "unlinked";
      state.fileName = "";
      writeDenied = false;
      clearReadOnlyNotice();
      state.message = "";
      core.writeMeta({ linked: false, fileName: "" });
      notify();
    }

    // --- Détection des changements : on écoute le stockage lui-même, sans toucher au reste du code ---
    function isLocal(target) {
      try { return target === win.localStorage; } catch (error) { return false; }
    }
    function hookStorage() {
      const proto = win.Storage && win.Storage.prototype;
      if (!proto || proto.__profileSyncHooked) return;
      proto.__profileSyncHooked = true;
      const originalSet = proto.setItem;
      const originalRemove = proto.removeItem;
      const originalClear = proto.clear;
      proto.setItem = function setItem(key, value) {
        const watched = isLocal(this) && core.isSyncKey(String(key));
        const before = watched ? this.getItem(key) : null;
        const result = originalSet.apply(this, arguments);
        if (watched && !applying) core.unnoteKey(String(key));
        if (watched && before !== String(value)) {
          onLocalChange(false);
          // Session 27 : le dernier avatar utilisé est écrit dans le fichier presque tout de suite (pas 2 s plus tard),
          // sinon fermer l'onglet juste après un changement d'avatar rechargeait l'ancien au prochain chargement.
          if (!applying && /avatar-active-preset|recent-presets/.test(String(key))) scheduleSave(150);
        }
        return result;
      };
      proto.removeItem = function removeItem(key) {
        const watched = isLocal(this) && core.isSyncKey(String(key)) && this.getItem(key) !== null;
        if (watched && !applying) core.noteRemovedKeys([String(key)]);
        const result = originalRemove.apply(this, arguments);
        if (watched) onLocalChange(false);
        return result;
      };
      proto.clear = function clear() {
        const watched = isLocal(this);
        if (watched && !applying) {
          const keys = [];
          for (let i = 0; i < this.length; i += 1) keys.push(this.key(i));
          core.noteRemovedKeys(keys);
        }
        const result = originalClear.apply(this, arguments);
        if (watched) onLocalChange(false);
        return result;
      };
    }
    function hookAvatarStore() {
      const store = win.AvatarStore;
      if (!store || store.__profileSyncHooked) return;
      store.__profileSyncHooked = true;
      ["savePreset", "deletePreset"].forEach((name) => {
        const original = store[name];
        if (typeof original !== "function") return;
        store[name] = async function hooked() {
          const presetId = arguments[0] && typeof arguments[0] === "object" ? arguments[0].id : arguments[0];
          const result = await original.apply(this, arguments);
          if (!applying) { if (name === "deletePreset") core.notePresetRemoved(presetId); else core.unnotePreset(presetId); }
          onLocalChange(true);
          return result;
        };
      });
    }

    // Les autres fenêtres de l'appli (Reactive image, bande d'avatars) écrivent dans le même stockage sans passer
    // par les accroches ci-dessus : on les écoute, sinon leurs changements n'atteignaient jamais le fichier.
    function hookOtherWindows() {
      win.addEventListener("storage", (event) => {
        let local = false;
        try { local = event.storageArea === win.localStorage; } catch (error) { /* ignoré */ }
        if (!local) return;
        if (event.key === null || core.isSyncKey(event.key)) onLocalChange(false);
      });
      if (typeof win.BroadcastChannel === "function") {
        try {
          const channel = new win.BroadcastChannel("webrtc-call-avatar-presets");
          channel.addEventListener("message", (event) => {
            if (event.data && event.data.type === "presets-changed") {
              // Suppression faite dans la fenêtre Reactive image : à retenir, sinon le fichier recrée l'avatar.
              if (typeof event.data.deleted === "string" && event.data.deleted) core.notePresetRemoved(event.data.deleted);
              onLocalChange(true);
            }
          });
        } catch (error) { /* ignoré */ }
      }
      // Onglet masqué / fermé : on écrit tout de suite ce qui est en attente.
      doc.addEventListener("visibilitychange", () => { if (doc.visibilityState === "hidden" && saveTimer) { win.clearTimeout(saveTimer); saveTimer = null; saveNow(); } });
    }

    function bindPanel() {
      const on = (id, handler) => {
        const element = doc.getElementById(id);
        if (element) element.addEventListener("click", () => handler().catch(reportError));
      };
      on("profile-link", linkExisting);
      on("profile-authorize", () => (writeDenied ? relinkForWrite() : reactivate()));
      on("profile-create", createNew);
      on("profile-unlink", unlink);
      on("profile-sync-now", async () => { if (state.mode === "manual") { await downloadProfile(); return; } presetsDirty = true; core.touch(); await saveNow(); });
      refreshPanel();
    }

    // Glisser-déposer : un fichier de réglages déposé n'importe où dans la page est chargé en entier.
    function bindDrop() {
      const hasFiles = (event) => event.dataTransfer && Array.from(event.dataTransfer.types || []).includes("Files");
      doc.addEventListener("dragover", (event) => { if (hasFiles(event) && !event.target.closest?.("form, .chat-form")) event.preventDefault(); });
      doc.addEventListener("drop", (event) => {
        if (!hasFiles(event) || event.target.closest?.("form, .chat-form")) return;
        const file = Array.from(event.dataTransfer.files || []).find((f) => /\.json$/i.test(f.name));
        if (!file) return;
        event.preventDefault();
        importProfile(file).catch(reportError);
      });
    }

    async function start() {
      ["pointerdown", "keydown"].forEach((name) => doc.addEventListener(name, endStartupQuiet, { capture: true, once: true }));
      bindDrop();
      hookStorage();
      hookAvatarStore();
      hookOtherWindows();
      if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", bindPanel, { once: true });
      else bindPanel();
      // Dernière chance d'écrire quand l'onglet se ferme (sinon la date locale plus récente fera repartir la sauvegarde au prochain démarrage).
      win.addEventListener("pagehide", () => { if (saveTimer) { saveNow(); } });
      if (!supported) { endStartupQuiet(); notify(); armPermissionGesture(); return; }
      try {
        state.handle = await loadHandle();
      } catch (error) { state.handle = null; }
      if (!state.handle) { endStartupQuiet(); state.mode = "unlinked"; notify(); armPermissionGesture(); return; }
      state.fileName = state.handle.name;
      let permission = "prompt";
      try { permission = await state.handle.queryPermission({ mode: "readwrite" }); } catch (error) { /* ignoré */ }
      writeDenied = permission === "denied";
      if (permission === "granted") {
        try { await syncFromFile(); } catch (error) { state.mode = "error"; state.message = `Lecture du fichier impossible : ${error && error.message ? error.message : error}`; }
        endStartupQuiet(); // fichier lu : à partir d'ici, tout changement local est une vraie modification
        notify();
        armPermissionGesture();
      } else {
        state.mode = "needs-permission";
        // V35.9 : même sans autorisation d'écriture, on tente de LIRE le fichier (le navigateur peut avoir gardé la lecture).
        let loaded = false;
        try { await syncFromFile({ readOnly: true }); loaded = true; } catch (error) { /* lecture à reconfirmer par un clic */ }
        if (state.mode === "needs-permission") state.message = writeDenied ? writeDeniedMessage() : (loaded ? notSavingMessage(state.fileName) : state.message);
        endStartupQuiet();
        notify();
        armPermissionGesture();
        showEditPrompt();
      }
    }

    // V34.8 : indicateur « chargement en cours » pendant la liaison / création du profil (sinon on croit que rien ne se passe et on recommence).
    function setBusy(text) {
      let el = doc.getElementById("profile-busy");
      if (!text) { if (el) el.hidden = true; return; }
      if (!el) {
        el = doc.createElement("div");
        el.id = "profile-busy";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        el.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99999;padding:10px 18px;border-radius:8px;background:#16213e;color:#fff;border:1px solid #4da3ff;font:14px system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45)";
        doc.body.appendChild(el);
      }
      el.textContent = text;
      el.hidden = false;
    }
    function withBusy(text, run) {
      return async (...args) => {
        setBusy(text);
        try {
          const result = await run(...args);
          win.setTimeout(() => setBusy(""), 4000); // la page se recharge en général juste après ; sinon le message disparaît seul
          return result;
        } catch (error) { setBusy(""); throw error; }
      };
    }
    linkExisting = withBusy("Chargement du fichier de profil en cours… (ne ferme pas la page)", linkExisting);
    createNew = withBusy("Création du fichier de profil en cours…", createNew);

    // V34.14 : appelé quand le créateur change un son de salle (IndexedDB : le patch de localStorage ne le voit pas).
    function soundsChanged(kind, removed) {
      if (removed) core.noteSoundRemoved(kind); else core.unnoteSound(kind);
      core.touch();
      scheduleSave(150);
    }
    return { state, start, saveNow, linkExisting, createNew, unlink, soundsChanged, onChange: (listener) => listeners.add(listener) };
  }

  const api = { createCore, constants: { PREFIX, META_KEY, APP, VERSION, FILE_NAME } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined" && global === window) {
    // V35.4 : plus aucune copie serveur ; on purge l'ancienne autorisation par pseudo restée dans ce navigateur.
    try { window.localStorage.removeItem("wrtc-profile-server-v1"); } catch (error) { /* stockage indisponible */ }
    try { window.localStorage.removeItem("webrtc-call-room-sounds-v1"); } catch (error) { /* stockage indisponible */ }
    const sync = createBrowserSync(window);
    api.sync = sync;
    window.ProfileSync = api;
    sync.start().catch((error) => console.error("Synchronisation du profil impossible:", error));
  }
})(typeof window !== "undefined" ? window : globalThis);
