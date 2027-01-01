// Session 29 : import de sauvegarde (micro, réglages Reactive, avatar), couleurs par défaut fixes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const sync = read("public", "profile-sync.js");
const client = read("public", "client.js");
const { createCore, constants } = require("../public/profile-sync.js");

const GIF = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

(async () => {
  const core = createCore({ storage: fakeStorage(), getAvatarStore: () => null, now: () => 1000 });

  // 1. Un avatar animé volumineux ou avec un type MIME à paramètres n'est plus écarté en silence.
  const big = "data:image/gif;base64," + "A".repeat(2_000_000); // > ancienne limite de 1,4 Mo
  const withParams = "data:image/png;charset=utf-8;base64,iVBORw0KGgo=";
  const profile = core.parse(JSON.stringify({
    app: constants.APP, version: 2, updatedAt: 5, presetsComplete: true,
    settings: { "webrtc-call-devices-v1": "{\"audio\":\"x\",\"audioLabel\":\"Micro\"}", "webrtc-call-voice-sensitivity-v1": "70" },
    presets: [
      { id: "gros", name: "Gros", idle: big, talking: GIF },
      { id: "params", name: "Params", idle: withParams },
      { id: "mixte", name: "Mixte", idle: GIF, talking: "javascript:alert(1)" }, // image invalide vidée, preset gardé
      { id: "mauvais", name: "Mauvais", idle: "javascript:alert(1)" },            // aucune image valable : écarté
    ],
  }));
  assert.deepEqual(profile.presets.map((p) => p.id), ["gros", "params", "mixte"]);
  assert.equal(profile.presets[2].talking, "", "image invalide vidée, pas de preset perdu");
  assert.equal(profile.degraded, 2, "les avatars écartés ou incomplets sont comptés (et annoncés à la personne)");
  assert.equal(profile.presetsComplete, false, "un avatar écarté : jamais de suppression locale en miroir");
  assert.equal(profile.settings["webrtc-call-voice-sensitivity-v1"], "70", "réglage Reactive repris");

  // 2. L'import est prioritaire sur le fichier relié, et les écritures de démarrage ne comptent plus comme des modifications.
  assert.match(sync, /linked: hadFile \? core\.readMeta\(\)\.linked : false/, "import : la liaison est gardée (plus de vieux fichier rechargé par-dessus)");
  assert.match(sync, /updatedAt: Math\.max\(Date\.now\(\), profile\.updatedAt \+ 1\)/, "import daté « maintenant »");
  assert.match(sync, /reloadOnce\(true\)/, "import : rechargement toujours forcé");
  assert.match(sync, /if \(startupQuiet\) return;/, "écritures automatiques de démarrage ignorées");

  // 3. Ancien avatar (ancien format) repris même si un preset vide « Avatar 1 » existe déjà.
  const dbCode = read("public", "avatar-store.js");
  const presets = new Map([["blank", { id: "blank", name: "Avatar 1", idle: "", talking: "" }]]);
  const ctx = { window: {}, globalThis: null, console, navigator: {}, indexedDB: undefined };
  ctx.globalThis = ctx;
  const src = dbCode.replace(/async function listPresets\(\) \{[\s\S]*?\n  \}\n/, "async function listPresets() { return [...__p.values()]; }\n")
    .replace(/async function savePreset\(preset\) \{[\s\S]*?\n  \}\n/, "async function savePreset(p) { const r = { ...p, updatedAt: 1 }; __p.set(p.id, r); return r; }\n")
    .replace(/async function deletePreset\(id\) \{[\s\S]*?\n  \}\n/, "async function deletePreset(id) { __p.delete(id); }\n");
  ctx.__p = presets;
  vm.runInNewContext(src, Object.assign(ctx, { self: ctx }));
  const Store = ctx.AvatarStore || ctx.window.AvatarStore;
  assert(Store, "AvatarStore chargé");
  const out = await Store.migrateLegacy({ idle: GIF, talking: GIF, presets: [{ id: "old1", name: "Mon chat", idle: GIF, talking: GIF }] });
  assert.deepEqual(Array.from(out, (p) => p.id), ["old1"], "ancien avatar repris");
  assert.equal(presets.has("blank"), false, "le preset vide automatique est supprimé");
  assert.equal(presets.get("old1").name, "Mon chat");
  const again = await Store.migrateLegacy({ idle: GIF });
  assert.deepEqual(Array.from(again, (p) => p.id), ["old1"], "des vrais avatars existent : rien n'est ajouté ni supprimé");

  // 4. Le preset vide ne passe jamais devant un vrai avatar au démarrage.
  const pick = vm.runInNewContext(client.slice(client.indexOf("function pickLastAvatarId"), client.indexOf("function renderAvatarAnimControls")) + "; pickLastAvatarId", {
    avatarPresets: [{ id: "blank", idle: "" }, { id: "real", idle: GIF }],
    localStorage: { getItem: () => "blank" }, AVATAR_ACTIVE_STORAGE_KEY: "k", readRecentPresetIds: () => [],
  });
  assert.equal(pick(""), "real", "avatar actif vide ignoré au profit du vrai avatar");

  // 5. Caméra : son nom est mémorisé (les identifiants changent d'une adresse à l'autre).
  assert.match(client, /cameraLabel: typeof stored\.cameraLabel/);
  assert.match(client, /preferredLabel: devicePreferences\.cameraLabel/);
  console.log("session29 : OK");
})().catch((e) => { console.error(e); process.exit(1); });
