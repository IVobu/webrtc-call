"use strict";
// Session 9 : profil automatique (public/profile-sync.js), cœur testé sans navigateur.
const assert = require("assert");
const { createCore, constants } = require("../public/profile-sync.js");

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

function fakeAvatarStore(initial = []) {
  const presets = new Map(initial.map((p) => [p.id, { ...p }]));
  return {
    isStorageSupported: () => true,
    listPresets: async () => Array.from(presets.values()),
    savePreset: async (p) => { const r = { ...p, originals: p.originals || {}, updatedAt: 1000 }; presets.set(p.id, r); return r; },
    deletePreset: async (id) => { presets.delete(id); },
    ids: () => Array.from(presets.keys()).sort(),
  };
}

const GIF = "data:image/gif;base64,R0lGODlh";
let clock = 1000;
const now = () => (clock += 10);

(async () => {
  // 1. Collecte : seuls les réglages de l'appli, jamais l'identité technique ni la méta de synchro.
  {
    const storage = fakeStorage({
      "webrtc-call-layout-v1": "{\"a\":1}",
      "webrtc-call-name-v1": "Nobu",
      "webrtc-call-client-id-v1": "SECRET-ID",
      "autre-site": "x",
    });
    const core = createCore({ storage, getAvatarStore: () => null, now });
    const settings = core.collectSettings();
    assert.deepStrictEqual(Object.keys(settings).sort(), ["webrtc-call-layout-v1", "webrtc-call-name-v1"]);
    assert.ok(!core.isSyncKey(constants.META_KEY), "la méta de synchro ne doit pas être synchronisée");
    const payload = core.buildPayload({ presets: [], complete: false });
    assert.strictEqual(payload.app, constants.APP);
    assert.ok(!JSON.stringify(payload).includes("SECRET-ID"), "client-id exporté");
  }

  // 2. touch() est strictement croissant ; la date locale décide du sens de la synchro.
  {
    const storage = fakeStorage();
    const core = createCore({ storage, getAvatarStore: () => null, now: () => 5 });
    const a = core.touch();
    const b = core.touch();
    assert.ok(b > a, "touch doit être strictement croissant");
  }

  // 3. Nouvelle adresse de site (rien en local) : le fichier est appliqué, rien n'est perdu côté fichier.
  {
    const storage = fakeStorage();
    const store = fakeAvatarStore();
    const core = createCore({ storage, getAvatarStore: () => store, now });
    const fileText = JSON.stringify({
      app: constants.APP, version: 2, updatedAt: 5000, presetsComplete: true,
      settings: { "webrtc-call-name-v1": "Nobu", "webrtc-call-voice-sensitivity-v1": "0.4", "webrtc-call-client-id-v1": "HACK", "pas-nous": "x" },
      presets: [{ id: "p1", name: "Chat", idle: GIF, talking: GIF }, { id: "bad", name: "x", idle: "javascript:alert(1)" }],
    });
    const profile = core.parse(fileText);
    assert.ok(profile);
    assert.deepStrictEqual(Object.keys(profile.settings).sort(), ["webrtc-call-name-v1", "webrtc-call-voice-sensitivity-v1"]);
    assert.deepStrictEqual(profile.presets.map((p) => p.id), ["p1"], "preset invalide non filtré");
    assert.strictEqual(core.decide(profile), "pull");
    const result = await core.apply(profile, { mirror: false });
    assert.strictEqual(result.settingsChanged, 2);
    assert.strictEqual(result.presetsSaved, 1);
    assert.strictEqual(storage.getItem("webrtc-call-name-v1"), "Nobu");
    assert.strictEqual(storage.getItem("webrtc-call-client-id-v1"), null);
    assert.deepStrictEqual(store.ids(), ["p1"]);
  }

  // 4. Fusion à la première liaison : les presets locaux sont conservés ; en miroir ils suivent le fichier.
  {
    const storage = fakeStorage({ "webrtc-call-layout-v1": "{}" });
    const store = fakeAvatarStore([{ id: "local", name: "L", idle: GIF, updatedAt: 1 }]);
    const core = createCore({ storage, getAvatarStore: () => store, now });
    const profile = core.parse(JSON.stringify({
      app: constants.APP, version: 2, updatedAt: 9000, presetsComplete: true,
      settings: { "webrtc-call-name-v1": "A" }, presets: [{ id: "remote", name: "R", idle: GIF }],
    }));
    await core.apply(profile, { mirror: false });
    assert.deepStrictEqual(store.ids(), ["local", "remote"], "la fusion ne doit rien supprimer");
    assert.strictEqual(storage.getItem("webrtc-call-layout-v1"), "{}");
    await core.apply(profile, { mirror: true });
    assert.deepStrictEqual(store.ids(), ["remote"], "en miroir, le fichier fait foi");
    assert.strictEqual(storage.getItem("webrtc-call-layout-v1"), null);
  }

  // 5. Protection : un fichier dont la liste de presets est incomplète ne supprime jamais de presets locaux.
  {
    const storage = fakeStorage();
    const store = fakeAvatarStore([{ id: "keep", name: "K", idle: GIF, updatedAt: 1 }]);
    const core = createCore({ storage, getAvatarStore: () => store, now });
    const profile = core.parse(JSON.stringify({
      app: constants.APP, version: 2, updatedAt: 9000, presetsComplete: false, settings: {}, presets: [],
    }));
    await core.apply(profile, { mirror: true });
    assert.deepStrictEqual(store.ids(), ["keep"]);
  }

  // 6. Décision pull / push / same selon les dates.
  {
    const storage = fakeStorage({ "webrtc-call-name-v1": "A" });
    const core = createCore({ storage, getAvatarStore: () => null, now });
    core.writeMeta({ linked: true, updatedAt: 100 });
    const base = { settings: { "webrtc-call-name-v1": "A" }, presets: [], presetsComplete: true };
    assert.strictEqual(core.decide({ ...base, updatedAt: 200 }), "pull", "fichier plus récent");
    assert.strictEqual(core.decide({ ...base, updatedAt: 50 }), "push", "local plus récent");
    assert.strictEqual(core.decide({ ...base, updatedAt: 100 }), "same");
    assert.strictEqual(core.decide({ ...base, updatedAt: 100, settings: { "webrtc-call-name-v1": "B" } }), "push");
  }

  // 7. Fichiers étrangers ou illisibles refusés (jamais écrasés par erreur), anciens exports v1 acceptés.
  {
    const core = createCore({ storage: fakeStorage(), getAvatarStore: () => null, now });
    assert.strictEqual(core.parse("pas du json"), null);
    assert.strictEqual(core.parse(JSON.stringify({ app: "autre", settings: {} })), null);
    const v1 = core.parse(JSON.stringify({ app: constants.APP, version: 1, exportedAt: "2026-10-25T10:00:00Z", settings: { "webrtc-call-name-v1": "Z" }, presets: [] }));
    assert.ok(v1 && v1.updatedAt > 0, "export v1 de la session 8 non repris");
  }

  // 8. Une sauvegarde ne fait JAMAIS perdre de réglages : fusion avec le fichier (cas « le fichier revient en arrière
  //    avec moins de paramètres » : navigateur d'une autre adresse, stockage vidé…).
  {
    const fileCore = createCore({ storage: fakeStorage({ "webrtc-call-a-v1": "1", "webrtc-call-b-v1": "2", "webrtc-call-c-v1": "3" }), getAvatarStore: () => fakeAvatarStore([{ id: "p1", name: "P1" }, { id: "p2", name: "P2" }]), now });
    const fileText = JSON.stringify(fileCore.buildPayload(await fileCore.readLocalPresets()));

    // Navigateur pauvre : un seul réglage (valeur différente) et un seul preset.
    const storage = fakeStorage({ "webrtc-call-a-v1": "LOCAL" });
    const store = fakeAvatarStore([{ id: "p1", name: "P1" }]);
    const core = createCore({ storage, getAvatarStore: () => store, now });
    const merged = core.mergeForPush(core.buildPayload(await core.readLocalPresets()), fileText);
    assert.strictEqual(merged.payload.settings["webrtc-call-a-v1"], "LOCAL", "la valeur locale gagne");
    assert.strictEqual(merged.payload.settings["webrtc-call-b-v1"], "2", "réglage du fichier conservé");
    assert.strictEqual(merged.payload.settings["webrtc-call-c-v1"], "3");
    assert.deepStrictEqual(merged.payload.presets.map((p) => p.id).sort(), ["p1", "p2"], "preset du fichier conservé");
    assert.deepStrictEqual(merged.addedSettings.sort(), ["webrtc-call-b-v1", "webrtc-call-c-v1"]);

    // Suppressions volontaires : seules elles retirent quelque chose.
    core.noteRemovedKeys(["webrtc-call-b-v1", "autre-site"]);
    core.notePresetRemoved("p2");
    const after = core.mergeForPush(core.buildPayload(await core.readLocalPresets()), fileText);
    assert.ok(!("webrtc-call-b-v1" in after.payload.settings), "réglage supprimé volontairement");
    assert.ok("webrtc-call-c-v1" in after.payload.settings);
    assert.deepStrictEqual(after.payload.presets.map((p) => p.id), ["p1"], "preset supprimé volontairement");
    core.unnoteKey("webrtc-call-b-v1");
    assert.ok("webrtc-call-b-v1" in core.mergeForPush(core.buildPayload(await core.readLocalPresets()), fileText).payload.settings, "réécrit après coup : de retour");
    core.clearRemoved();
    assert.deepStrictEqual(core.readMeta().removedKeys, []);

    // Fichier vide ou absent : le contenu local est écrit tel quel.
    const payload = core.buildPayload(await core.readLocalPresets());
    assert.strictEqual(core.mergeForPush(payload, "").payload, payload);
  }

  console.log("profile-sync : OK");
})().catch((error) => { console.error(error); process.exit(1); });
