// V34.14 : sons de salle portés par le profil dans un champ dédié (« roomSounds »), stockés dans IndexedDB, jamais dans localStorage.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const { createCore } = require("../public/profile-sync.js");
const RoomSounds = require("../public/room-sounds.js");
const SoundsStoreModule = require("../public/room-sounds-store.js");

const A = "data:audio/mpeg;base64,SUQzAwAAAAAA";
const B = "data:audio/ogg;base64,T2dnUwAA";
const C = "data:audio/wav;base64,UklGRgAA";
function fakeStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return { get length() { return map.size; }, key: (i) => Array.from(map.keys())[i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); }, dump: () => Object.fromEntries(map) };
}
function fakeSoundStore(initial, failing) {
  let data = { join: "", leave: "", notify: "", ...(initial || {}) };
  return { readAll: async () => { if (failing) throw new Error("base illisible"); return { ...data }; }, writeAll: async (next) => { if (failing) throw new Error("écriture impossible"); data = { ...next }; }, dump: () => ({ ...data }) };
}
function fakePresetStore(list) { const m = new Map((list || []).map((p) => [p.id, p])); return { isStorageSupported: () => true, listPresets: async () => [...m.values()], savePreset: async (p) => { m.set(p.id, p); return p; }, deletePreset: async (id) => { m.delete(id); }, ids: () => [...m.keys()] }; }
const make = (soundStore, presetStore, storage) => createCore({ storage: storage || fakeStorage(), getAvatarStore: () => presetStore || null, getSoundStore: () => soundStore, sanitizeSounds: RoomSounds.sanitize });
const fileText = (extra) => JSON.stringify({ app: "webrtc-call-profile", version: 2, updatedAt: 5, settings: {}, presets: [], presetsComplete: false, ...extra });

(async () => {
  // 1. Écriture : champ dédié, hors « settings », absent si la lecture a échoué.
  const core = make(fakeSoundStore({ join: A, notify: B }));
  const state = await core.readLocalPresets();
  assert.strictEqual(state.sounds.ok, true);
  const payload = core.buildPayload(state);
  assert.deepStrictEqual(payload.roomSounds, { join: A, leave: "", notify: B });
  assert.deepStrictEqual(Object.keys(payload.settings), [], "les sons ne sont pas des réglages (localStorage)");
  const originalError = console.error; console.error = () => {};
  const broken = make(fakeSoundStore({ join: A }, true));
  const brokenPayload = broken.buildPayload(await broken.readLocalPresets());
  console.error = originalError;
  assert.ok(!("roomSounds" in brokenPayload), "lecture ratée : champ omis, jamais écrit vide");

  // 2. Lecture : ancien fichier sans champ = null ; données invalides écartées.
  assert.strictEqual(core.parse(fileText({})).roomSounds, null);
  assert.deepStrictEqual(core.parse(fileText({ roomSounds: { join: A, leave: "http://x/a.mp3", notify: "data:text/html;base64,AAAA" } })).roomSounds, { join: A, leave: "", notify: "" });
  assert.strictEqual(core.parse(fileText({ roomSounds: "oups" })).roomSounds, null);

  // 3. Restauration (fusion) : remplit seulement ce qui manque ici.
  const store1 = fakeSoundStore({ join: B });
  const r1 = await make(store1).apply(make(store1).parse(fileText({ roomSounds: { join: A, leave: C, notify: "" } })), { mirror: false });
  assert.deepStrictEqual(store1.dump(), { join: B, leave: C, notify: "" }, "le son local est gardé, le son manquant est ajouté");
  assert.strictEqual(r1.soundsChanged, 1);
  // miroir : le fichier fait foi
  const store2 = fakeSoundStore({ join: B, notify: A });
  await make(store2).apply(make(store2).parse(fileText({ roomSounds: { join: A, leave: "", notify: "" } })), { mirror: true });
  assert.deepStrictEqual(store2.dump(), { join: A, leave: "", notify: "" });
  // fichier sans champ : rien ne change
  const store3 = fakeSoundStore({ join: B });
  await make(store3).apply(make(store3).parse(fileText({})), { mirror: true });
  assert.deepStrictEqual(store3.dump(), { join: B, leave: "", notify: "" }, "ancien fichier : les sons locaux ne sont jamais effacés");

  // 4. Un échec des sons ne bloque NI les réglages NI les avatars.
  const saved = fakePresetStore();
  const failingStore = fakeSoundStore({}, true);
  const failCore = make(failingStore, saved);
  console.error = () => {};
  const res = await failCore.apply(failCore.parse(JSON.stringify({ app: "webrtc-call-profile", version: 2, updatedAt: 5, settings: { "webrtc-call-name-v1": "Amé" }, roomSounds: { join: A }, presets: [{ id: "p1", name: "Moi", idle: "data:image/gif;base64,R0lGODlh", talking: "", updatedAt: 1 }], presetsComplete: false })), { mirror: false });
  console.error = originalError;
  assert.deepStrictEqual(saved.ids(), ["p1"], "avatars restaurés malgré l'échec des sons");
  assert.strictEqual(res.settingsChanged, 1);

  // 5. Fusion à l'écriture : le fichier garde un son que ce navigateur ne connaît pas, sauf « son d'origine » choisi ici.
  const mCore = make(fakeSoundStore({ join: A }));
  const mPayload = mCore.buildPayload(await mCore.readLocalPresets());
  const fileWith = fileText({ roomSounds: { join: B, leave: C, notify: B } });
  let merged = mCore.mergeForPush(mPayload, fileWith).payload.roomSounds;
  assert.deepStrictEqual(merged, { join: A, leave: C, notify: B }, "le local gagne ; le fichier complète le reste");
  mCore.noteSoundRemoved("notify");
  merged = mCore.mergeForPush(mPayload, fileWith).payload.roomSounds;
  assert.strictEqual(merged.notify, "", "son d'origine choisi ici : pas ressuscité");
  assert.strictEqual(merged.leave, C);
  mCore.unnoteSound("notify");
  assert.strictEqual(mCore.mergeForPush(mPayload, fileWith).payload.roomSounds.notify, B);
  mCore.noteSoundRemoved("leave"); mCore.clearRemoved();
  assert.deepStrictEqual(mCore.readMeta().removedSounds, [], "suppressions vidées après une sauvegarde");
  mCore.noteSoundRemoved("pirate");
  assert.deepStrictEqual(mCore.readMeta().removedSounds, [], "type inconnu ignoré");
  // lecture locale ratée : le champ du fichier est repris tel quel (jamais effacé)
  console.error = () => {};
  const unreadable = make(fakeSoundStore({}, true));
  const uPayload = unreadable.buildPayload(await unreadable.readLocalPresets());
  console.error = originalError;
  assert.deepStrictEqual(unreadable.mergeForPush(uPayload, fileWith).payload.roomSounds, { join: B, leave: C, notify: B });

  // 6. Aucun son dans localStorage ; branchements.
  const client = read("public", "client.js");
  assert.ok(!/localStorage[^;\n]*room-sounds/.test(client) && !client.includes("saveRoomSoundChoice"));
  assert.match(client, /window\.RoomSoundsStore\.set\(kind, data\)/);
  assert.equal((client.match(/applySavedRoomSounds\(\);/g) || []).length, 2, "réappliqués à chaque entrée");
  assert.match(client, /function applySavedRoomSounds\(\) \{\s*if \(!isRoomCreator\(\) \|\| !window\.RoomSoundsStore\) return;/);
  assert.match(client, /if \(saved\[kind\] && !roomSounds\[kind\]\)/);
  const sync = read("public", "profile-sync.js");
  assert.ok(sync.includes('"webrtc-call-room-sounds-v1"') && sync.includes("removeItem(\"webrtc-call-room-sounds-v1\")"), "ancienne clé localStorage toujours exclue et purgée");
  assert.match(sync, /soundsChanged\(kind, removed\)/);
  const html = read("public", "index.html");
  const order = ["room-sounds.js", "room-sounds-store.js", "profile-sync.js", "client.js"].map((f) => html.indexOf(`src="${f}"`));
  assert.ok(order.every((n) => n > 0) && order.every((n, i) => !i || n > order[i - 1]), "ordre de chargement : sons, stockage, profil, client");
  assert.deepStrictEqual(SoundsStoreModule.KINDS, ["join", "leave", "notify"]);
  const refused = await SoundsStoreModule.create(null, RoomSounds).readAll().then(() => "ok", () => "refusé");
  assert.strictEqual(refused, "refusé", "sans IndexedDB : erreur claire, jamais d'effacement");
  assert.ok(JSON.parse(read("package.json")).scripts.test.includes("tests/v34-14.test.js"));
  console.log("v34-14.test.js OK");
})().catch((error) => { console.error(error); process.exit(1); });
