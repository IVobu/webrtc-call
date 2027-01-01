// Session 27 : réglages PiP des avatars (forme, position, animations, pseudos…), chat désactivé par défaut,
// dernier avatar chargé avec la sauvegarde, accueil = 5 premiers avatars de l'ordre des Réglages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
const tools = pub("share-tools.js");
const client = pub("client.js");
const sync = pub("profile-sync.js");
const html = pub("index.html");
const slice = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); assert(i >= 0 && j > i, `marqueur introuvable : ${a}`); return src.slice(i, j); };

// 1. Chat du rail activé par défaut, chat flottant (fenêtre) fermé par défaut
assert.match(tools, /toggle\("rail-chat-off", t\.railChat === false\)/);
assert.match(tools, /rc\.checked = t\.railChat !== false/);
assert.match(tools, /if \(readState\(\)\.on === true\) setChatOverlay\(true\)/, "chat flottant fermé par défaut");

// 2. Réglages PiP : tous les champs existent
["pip-avatars-mode", "pip-avatars-pos", "pip-avatars-layout", "pip-avatars-size", "pip-avatars-shape", "pip-avatars-border",
  "pip-avatars-names", "pip-avatars-anim", "pip-avatars-self", "pip-avatars-dim", "pip-show-chat"].forEach((id) => {
  assert(tools.includes(`"${id}"`), `champ PiP manquant : ${id}`);
});

// 3. Dessin : exécution réelle de drawSpeakers avec un faux contexte
function run(settings, tiles, animStyle) {
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...args) => calls.push([String(k), ...args])), set: (t, k, v) => { t[k] = v; calls.push(["set:" + k, v]); return true; } });
  const code = slice(tools, "  function collectSpeakers()", "  // Chat flottant ouvert");
  const makeTile = (name, speaking) => ({
    id: name === "moi" ? "local-tile" : "",
    classList: { contains: (c) => c === "speaking" && speaking },
    querySelector: (sel) => {
      if (sel === ".video-label") return { textContent: name };
      if (sel === "img.avatar-view:not(.hidden)") return { complete: true, naturalWidth: 100, naturalHeight: 100, offsetWidth: 100, offsetHeight: 100, __anim: true };
      if (sel === ".avatar-fallback") return null;
      return null;
    },
  });
  const context = {
    pipSettings: settings, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), console,
    document: { querySelectorAll: () => tiles.map((t) => makeTile(t[0], t[1])) },
    getComputedStyle: (el) => (el && el.__anim ? animStyle : { getPropertyValue: () => "#ff0000", backgroundColor: "rgb(1,2,3)" }),
  };
  vm.runInNewContext(`${code}; this.api = { drawSpeakers };`, context);
  context.api.drawSpeakers(ctx, 800, 450, 1);
  return calls;
}
const base = { avatars: "all", pos: "bottom", size: "medium", shape: "circle", border: true, names: true, anim: true, self: true, layout: "auto", dimIdle: true };
const tilesAll = [["a", true], ["b", false], ["moi", false]];
const has = (calls, name) => calls.some((c) => c[0] === name);
const count = (calls, name) => calls.filter((c) => c[0] === name).length;
const bounce = { transform: "matrix(1, 0, 0, 1, 0, -4)", scale: "none", translate: "none", rotate: "none", transformOrigin: "50px 100px" };
const still = { transform: "none", scale: "none", translate: "none", rotate: "none", transformOrigin: "50px 100px" };

let c = run(base, tilesAll, bounce);
assert(has(c, "arc") && has(c, "stroke") && has(c, "strokeText"), "rond + contour + pseudos par défaut");
assert(has(c, "transform"), "animation appliquée");
c = run({ ...base, anim: false }, tilesAll, bounce);
assert(!has(c, "transform"), "animations coupées dans le PiP");
c = run({ ...base, shape: "none" }, tilesAll, still);
assert(!has(c, "clip") && !has(c, "arc") && !has(c, "stroke"), "sans forme : ni découpe ni contour");
c = run({ ...base, shape: "square", border: false, names: false }, tilesAll, still);
assert(has(c, "rect") && !has(c, "stroke") && !has(c, "strokeText"), "carré, sans contour ni pseudo");
c = run({ ...base, self: false }, tilesAll, still);
assert.equal(count(c, "drawImage"), 2, "mon avatar retiré");
c = run({ ...base, avatars: "off" }, tilesAll, still);
assert.equal(c.length, 0, "avatars retirés du PiP");
const firstX = (calls) => calls.find((x) => x[0] === "drawImage")[2];
assert(firstX(run({ ...base, pos: "bottom-left" }, tilesAll, still)) < firstX(run({ ...base, pos: "bottom-right" }, tilesAll, still)), "positions gauche / droite");
const firstY = (calls) => calls.find((x) => x[0] === "drawImage")[3];
assert(firstY(run({ ...base, pos: "top" }, tilesAll, still)) < firstY(run({ ...base, pos: "bottom" }, tilesAll, still)), "haut / bas");
const ys = (calls) => calls.filter((x) => x[0] === "drawImage").map((x) => x[3]);
assert(new Set(ys(run({ ...base, pos: "left" }, tilesAll, still))).size === 3, "côté gauche : colonne");
assert(new Set(ys(run({ ...base, pos: "bottom" }, tilesAll, still))).size === 1, "bas : ligne");

// 4. Dernier avatar au chargement de la sauvegarde
assert.match(client, /function pickLastAvatarId\(/);
assert.match(client, /reloadAvatarPresetsFromStore\(\{ adoptStored: true \}\)/);
{
  const store = new Map();
  const code = slice(client, "function pickLastAvatarId(", "function renderAvatarAnimControls()");
  const context = { avatarPresets: [{ id: "a" }, { id: "b" }, { id: "c" }], AVATAR_ACTIVE_STORAGE_KEY: "act", readRecentPresetIds: () => ["zzz", "c", "a"], localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) } };
  vm.runInNewContext(`${code}; this.pick = pickLastAvatarId;`, context);
  assert.equal(context.pick(""), "c", "pas d'actif mémorisé : dernier utilisé existant");
  store.set("act", "b");
  assert.equal(context.pick(""), "b", "actif mémorisé prioritaire");
  store.set("act", "supprime");
  assert.equal(context.pick(""), "c", "actif disparu : dernier utilisé");
}
assert.match(sync, /avatar-active-preset\|recent-presets/);

// 5. Accueil = 5 premiers de la liste des Réglages
{
  const code = slice(client, "function getRecentAvatarPresets()", "function renderAvatarPresetGrids()");
  const presets = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
  const context = { RECENT_PRESETS_MAX: 5, groupSettingsPresets: (list) => [{ folder: null, presets: list }], getSettingsVisiblePresets: () => presets.slice().reverse() };
  vm.runInNewContext(`${code}; this.get = getRecentAvatarPresets;`, context);
  assert.deepEqual(Array.from(context.get(), (p) => p.id), ["p7", "p6", "p5", "p4", "p3"], "mêmes 5 premiers que les Réglages");
}
assert.match(html, /Les 5 premiers avatars/);
console.log("session27 OK");
