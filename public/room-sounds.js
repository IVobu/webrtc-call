// V34.11 : sons de la salle imposés par son créateur (arrivée, départ, notification de message).
// Module partagé : le serveur le charge pour valider, le client pour valider et jouer.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RoomSounds = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KINDS = ["join", "leave", "notify"];
  const MAX_LENGTH = 400000; // caractères d'une URL data: (environ 290 Ko de son) ; 3 sons au plus par salle
  const DATA_AUDIO = /^data:audio\/(mpeg|mp3|ogg|wav|x-wav|webm|mp4|aac|x-m4a|flac);base64,[A-Za-z0-9+/]+={0,2}$/;

  function emptySounds() { return { join: "", leave: "", notify: "" }; }
  function isValid(data) { return typeof data === "string" && data.length <= MAX_LENGTH && DATA_AUDIO.test(data); }
  // Copie propre : seuls les sons valides sont gardés.
  function sanitize(sounds) {
    const out = emptySounds();
    if (sounds && typeof sounds === "object") KINDS.forEach((kind) => { if (isValid(sounds[kind])) out[kind] = sounds[kind]; });
    return out;
  }
  // Change un son (data "" = remettre le son d'origine). Modifie `sounds` en place.
  function setSound(sounds, kind, data) {
    if (!KINDS.includes(kind)) return { success: false, error: "Type de son inconnu." };
    if (data !== "" && !isValid(data)) return { success: false, error: "Son refusé : MP3, OGG, WAV, WebM, AAC ou FLAC, 290 Ko au plus." };
    sounds[kind] = data;
    return { success: true };
  }

  return { KINDS, MAX_LENGTH, emptySounds, isValid, sanitize, setSound };
});
