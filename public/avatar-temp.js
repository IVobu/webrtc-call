(function (global) {
  "use strict";

  // Raccourci « avatar temporaire » (session 21).
  // Chaque avatar peut avoir un second raccourci qui l'active pendant X secondes, puis on revient
  // à l'avatar qu'on avait avant. Trois modes :
  //   always   : l'avatar temporaire remplace entièrement l'avatar de base pendant X secondes ;
  //   speaking : l'avatar temporaire n'apparaît que quand je parle (repos = avatar de base) ;
  //   silent   : l'avatar temporaire n'apparaît que quand je suis silencieux (parole = avatar de base).
  // Les réglages sont dans localStorage (une entrée par avatar) : ils ne dépendent pas du format du magasin d'avatars.
  const STORAGE_KEY = "webrtc-call-avatar-temp-shortcuts-v1";
  const MODES = ["always", "speaking", "silent"];
  const MODE_LABELS = {
    always: "Toujours",
    speaking: "Seulement quand je parle",
    silent: "Seulement quand je suis silencieux",
  };
  const DEFAULT_SECONDS = 5;
  const MIN_SECONDS = 1;
  const MAX_SECONDS = 600;

  // Réglages d'animation propres à la parole / au repos (pour assembler un avatar « mixte »).
  const SPEECH_ANIM_KEYS = ["style", "amplitude", "speed", "randomness", "spring", "springMs", "springMode", "springOn", "fadeIn"];

  function clampSeconds(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return DEFAULT_SECONDS;
    return Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, Math.round(number)));
  }

  function normalizeEntry(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    return {
      combo: typeof source.combo === "string" ? source.combo.slice(0, 60) : "",
      seconds: clampSeconds(source.seconds === undefined ? DEFAULT_SECONDS : source.seconds),
      mode: MODES.includes(source.mode) ? source.mode : "always",
    };
  }

  function read(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || "{}");
      const map = {};
      if (parsed && typeof parsed === "object") {
        Object.keys(parsed).forEach((id) => {
          const entry = normalizeEntry(parsed[id]);
          if (entry.combo) map[id] = entry;
        });
      }
      return map;
    } catch (error) {
      return {};
    }
  }

  function write(storage, map) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(map || {}));
      return true;
    } catch (error) {
      return false;
    }
  }

  // Met à jour (ou retire, si entry.combo est vide) l'entrée d'un avatar ; renvoie la nouvelle table.
  function setEntry(map, presetId, entry) {
    const next = Object.assign({}, map);
    const clean = normalizeEntry(entry);
    if (!clean.combo) delete next[presetId];
    else next[presetId] = clean;
    return next;
  }

  function removeEntry(map, presetId) {
    const next = Object.assign({}, map);
    delete next[presetId];
    return next;
  }

  // Avatar dont le raccourci temporaire correspond à la combinaison (les avatars supprimés sont ignorés).
  function findByCombo(map, combo, presetIds) {
    if (!combo) return null;
    const known = Array.isArray(presetIds) ? new Set(presetIds) : null;
    const id = Object.keys(map || {}).find((key) => map[key].combo === combo && (!known || known.has(key)));
    return id ? { presetId: id, entry: map[id] } : null;
  }

  // Qui utilise déjà cette combinaison côté « temporaire » ? exceptId : l'avatar en cours d'édition.
  function findConflict(map, combo, exceptId) {
    if (!combo) return null;
    const id = Object.keys(map || {}).find((key) => key !== exceptId && map[key].combo === combo);
    return id ? { presetId: id } : null;
  }

  function pick(source, keys) {
    const out = {};
    keys.forEach((key) => { out[key] = source[key]; });
    return out;
  }

  // Profil affiché pendant le temporaire. base / temp : { idle, talking, mutedImage, deafenedImage, anim }.
  // normalizeAnim : AvatarAnim.normalize (injecté pour rester testable sans navigateur).
  function compose(base, temp, mode, normalizeAnim) {
    const norm = typeof normalizeAnim === "function" ? normalizeAnim : (value) => value || {};
    const baseAnim = norm(base.anim);
    const tempAnim = norm(temp.anim);
    if (mode === "speaking") {
      // Repos = avatar de base ; parole = image « parle » de l'avatar temporaire.
      return {
        idle: base.idle || "",
        talking: temp.talking || temp.idle || "",
        mutedImage: base.mutedImage || "",
        deafenedImage: base.deafenedImage || "",
        anim: Object.assign({}, baseAnim, pick(tempAnim, SPEECH_ANIM_KEYS)),
      };
    }
    if (mode === "silent") {
      // Parole = avatar de base ; repos = image « repos » de l'avatar temporaire.
      return {
        idle: temp.idle || temp.talking || "",
        talking: base.talking || base.idle || "",
        mutedImage: temp.mutedImage || base.mutedImage || "",
        deafenedImage: temp.deafenedImage || base.deafenedImage || "",
        anim: Object.assign({}, tempAnim, pick(baseAnim, SPEECH_ANIM_KEYS)),
      };
    }
    return {
      idle: temp.idle || "",
      talking: temp.talking || "",
      mutedImage: temp.mutedImage || "",
      deafenedImage: temp.deafenedImage || "",
      anim: Object.assign({}, tempAnim),
    };
  }

  // Machine à états : un seul avatar temporaire à la fois, retour automatique à l'avatar de base.
  // deps : getActiveId(), getPreset(id), show(profile, info), restore(baseId), setTimer(fn, ms), clearTimer(handle), normalizeAnim.
  function createController(deps) {
    let state = null;
    const setTimer = deps.setTimer || ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = deps.clearTimer || ((handle) => clearTimeout(handle));

    function finish(restore) {
      if (!state) return false;
      const { baseId, timer } = state;
      clearTimer(timer);
      state = null;
      if (restore) deps.restore(baseId);
      return true;
    }

    return {
      isActive() { return Boolean(state); },
      getState() { return state ? { baseId: state.baseId, tempId: state.tempId, mode: state.mode } : null; },
      // Retour immédiat à l'avatar de base.
      cancel() { return finish(true); },
      // Quelque chose d'autre a déjà remplacé l'avatar affiché : on oublie le temporaire sans rien restaurer.
      forget() { return finish(false); },
      // Appui sur le raccourci temporaire de l'avatar tempId.
      trigger(tempId, entry) {
        const config = normalizeEntry(entry);
        const tempPreset = deps.getPreset(tempId);
        if (!tempPreset) return { action: "missing" };
        // Un second appui sur le même raccourci, ou sur celui de l'avatar de base, ramène à l'avatar d'avant.
        if (state && (state.tempId === tempId || state.baseId === tempId)) {
          finish(true);
          return { action: "cancelled" };
        }
        const baseId = state ? state.baseId : deps.getActiveId();
        if (!state && baseId === tempId) return { action: "same" };
        const basePreset = deps.getPreset(baseId);
        if (!basePreset) return { action: "missing" };
        if (state) clearTimer(state.timer);
        const timer = setTimer(() => finish(true), config.seconds * 1000);
        state = { baseId, tempId, mode: config.mode, timer };
        deps.show(compose(basePreset, tempPreset, config.mode, deps.normalizeAnim), {
          baseId, tempId, mode: config.mode, seconds: config.seconds,
        });
        return { action: "started", seconds: config.seconds, mode: config.mode, baseId };
      },
    };
  }

  const api = {
    STORAGE_KEY, MODES, MODE_LABELS, DEFAULT_SECONDS, MIN_SECONDS, MAX_SECONDS, SPEECH_ANIM_KEYS,
    clampSeconds, normalizeEntry, read, write, setEntry, removeEntry, findByCombo, findConflict, compose, createController,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.AvatarTemp = api;
})(typeof window !== "undefined" ? window : globalThis);
