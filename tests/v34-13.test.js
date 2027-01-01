// V34.13 (correctif) : les sons de salle ne sont plus stockés dans le navigateur ni dans le profil ;
// la restauration du profil ne s'arrête plus à la première écriture refusée.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const { createCore } = require("../public/profile-sync.js");

const KEY = "webrtc-call-room-sounds-v1";
function fakeStorage(initial, quotaChars) {
  const map = new Map(Object.entries(initial || {}));
  const used = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { const before = map.has(k) ? k.length + map.get(k).length : 0; if (quotaChars && used() - before + k.length + String(v).length > quotaChars) { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; } map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}
const profileText = (settings) => JSON.stringify({ app: "webrtc-call-profile", version: 2, updatedAt: 5, settings, presets: [], presetsComplete: false });

(async () => {
  // 1. La clé des sons n'est jamais lue, copiée ni restaurée.
  const storage = fakeStorage({ [KEY]: "x".repeat(1000), "webrtc-call-name-v1": "Amé" });
  const core = createCore({ storage, getAvatarStore: () => null });
  assert.deepStrictEqual(Object.keys(core.collectSettings()), ["webrtc-call-name-v1"], "les sons ne partent pas dans le profil");
  const parsed = core.parse(profileText({ [KEY]: "data:audio/mpeg;base64,AAAA", "webrtc-call-name-v1": "Amé" }));
  assert.ok(!(KEY in parsed.settings), "un vieux fichier contenant la clé : elle est ignorée à la lecture");

  // 2. Stockage presque plein : le gros réglage est refusé, MAIS le pseudo, les raccourcis et le reste sont restaurés.
  const quota = 5000;
  const full = fakeStorage({ "webrtc-call-filler": "f".repeat(3000) }, quota);
  const core2 = createCore({ storage: full, getAvatarStore: () => null });
  const file = core2.parse(profileText({
    "webrtc-call-big-v1": "b".repeat(4000),
    "webrtc-call-name-v1": "Amé",
    "webrtc-call-action-shortcuts-v1": "{\"mute\":\"Alt+M\"}",
    "webrtc-call-layout-v1": "{\"a\":1}",
  }));
  const originalError = console.error; console.error = () => {};
  let result;
  try { result = await core2.apply(file, { mirror: false }); } finally { console.error = originalError; }
  const after = full.dump();
  assert.strictEqual(after["webrtc-call-name-v1"], "Amé", "pseudo restauré");
  assert.strictEqual(after["webrtc-call-action-shortcuts-v1"], "{\"mute\":\"Alt+M\"}", "raccourcis restaurés");
  assert.strictEqual(after["webrtc-call-layout-v1"], "{\"a\":1}", "autres réglages restaurés");
  assert.ok(!("webrtc-call-big-v1" in after), "le réglage trop gros est refusé");
  assert.deepStrictEqual(result.settingsFailed, ["webrtc-call-big-v1"], "l'échec est signalé");
  assert.strictEqual(result.settingsChanged, 3);

  // 3. Les avatars (presets) sont restaurés même si un réglage a été refusé avant eux.
  const saved = [];
  const store = { isStorageSupported: () => true, listPresets: async () => [], savePreset: async (p) => { saved.push(p.id); return p; }, deletePreset: async () => {} };
  const core3 = createCore({ storage: fakeStorage({}, 300), getAvatarStore: () => store });
  const withPreset = core3.parse(JSON.stringify({ app: "webrtc-call-profile", version: 2, updatedAt: 5, settings: { "webrtc-call-big-v1": "b".repeat(2000), "webrtc-call-name-v1": "Amé" }, presets: [{ id: "p1", name: "Moi", idle: "data:image/gif;base64,R0lGODlh", talking: "", updatedAt: 1 }], presetsComplete: true }));
  console.error = () => {};
  try { await core3.apply(withPreset, { mirror: false }); } finally { console.error = originalError; }
  assert.deepStrictEqual(saved, ["p1"], "avatars restaurés malgré un réglage refusé");

  // 4. Le client ne stocke plus rien des sons dans le navigateur.
  const client = read("public", "client.js");
  assert.ok(!client.includes(KEY) && !client.includes("saveRoomSoundChoice") && !/localStorage[^;\n]*room-sounds/.test(client), "client.js : aucun son dans localStorage");
  const sync = read("public", "profile-sync.js");
  assert.ok(sync.includes(`"${KEY}"`) && sync.includes('removeItem("webrtc-call-room-sounds-v1")'), "clé exclue et purgée au démarrage");
  assert.ok(JSON.parse(read("package.json")).scripts.test.includes("tests/v34-13.test.js"));
  console.log("v34-13.test.js OK");
})().catch((error) => { console.error(error); process.exit(1); });
