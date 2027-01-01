// V34.14 : sons de salle du créateur, gardés dans IndexedDB (jamais dans localStorage : quota de ~5 M caractères déjà bien
// entamé par les avatars, voir V34.13). Le fichier de profil les porte dans un champ dédié « roomSounds ».
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RoomSoundsStore = api.create(root.indexedDB, root.RoomSounds);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const DB_NAME = "webrtc-call-room-sounds-v1";
  const STORE = "sounds";
  const KINDS = ["join", "leave", "notify"];

  function create(indexedDB, RoomSounds) {
    const clean = (value) => (RoomSounds && RoomSounds.sanitize ? RoomSounds.sanitize(value) : { join: "", leave: "", notify: "" });
    function open() {
      return new Promise((resolve, reject) => {
        if (!indexedDB) { reject(new Error("IndexedDB indisponible")); return; }
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("ouverture impossible"));
      });
    }
    function transact(mode, work) {
      return open().then((db) => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        let out;
        try { out = work(tx.objectStore(STORE)); } catch (error) { db.close(); reject(error); return; }
        tx.oncomplete = () => { db.close(); resolve(out && out.result !== undefined ? out.result : out); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error("transaction échouée")); };
      }));
    }
    // Lit les trois sons ; rejette si la base est illisible (l'appelant ne doit alors rien effacer).
    function readAll() {
      return open().then((db) => new Promise((resolve, reject) => {
        const found = {};
        const tx = db.transaction(STORE, "readonly");
        const store = tx.objectStore(STORE);
        KINDS.forEach((kind) => { const request = store.get(kind); request.onsuccess = () => { found[kind] = request.result; }; });
        tx.oncomplete = () => { db.close(); resolve(clean(found)); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error("lecture impossible")); };
      }));
    }
    // Écrit les trois sons d'un coup (valeur vide = supprimée).
    function writeAll(sounds) {
      const next = clean(sounds);
      return transact("readwrite", (store) => { KINDS.forEach((kind) => { if (next[kind]) store.put(next[kind], kind); else store.delete(kind); }); });
    }
    function set(kind, data) {
      if (!KINDS.includes(kind)) return Promise.reject(new Error("type inconnu"));
      return readAll().then((current) => { current[kind] = data; return writeAll(current); });
    }
    return { readAll, writeAll, set };
  }
  return { DB_NAME, STORE, KINDS, create };
});
