// Session 25 : secousses H/V, animations coupées localement, ressort sans conflit, menu des raccourcis.
const assert = require("assert");
const fs = require("fs");
global.AvatarShortcuts = require("../public/avatar-shortcuts.js");
const AA = require("../public/avatar-anim.js");
const SM = require("../public/shortcuts-menu.js");

function fakeEl() {
  const set = new Set();
  return { set, dataset: {}, style: { setProperty() {}, removeProperty() {} }, classList: {
    add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c),
    toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); },
  } };
}

for (const s of ["shakeh", "shakev"]) {
  assert.ok(AA.STYLES.includes(s) && AA.SPRING_MODES.includes(s), `${s} : style et ressort`);
  assert.equal(AA.normalize({ style: s, springMode: s }).style, s);
  const el = fakeEl();
  AA.apply(el, true, { style: s }, { animate: true });
  assert.ok(el.set.has(`avatar-anim-${s}`), `${s} : classe appliquée`);
}

// Désactivation locale : parole coupée, repos animé -> l'inactivité continue, la parole est immobile.
const a = fakeEl();
AA.apply(a, true, { style: "bounce", idleStyle: "sway" }, { animate: true, muteSpeech: true });
assert.ok(!a.set.has("avatar-bounce"), "parole coupée localement : immobile");
const b = fakeEl();
AA.apply(b, false, { style: "bounce", idleStyle: "sway" }, { animate: true, muteIdle: true });
assert.ok(!b.set.has("avatar-bounce") && !b.set.has("avatar-anim-sway"), "repos coupé localement : immobile");
const c = fakeEl();
AA.apply(c, false, { style: "bounce", idleStyle: "sway" }, { animate: true, muteSpeech: true });
assert.ok(c.set.has("avatar-anim-sway"), "couper la parole ne coupe pas le repos");

// Le ressort et la boucle ne se disputent plus « transform » : ressort sur scale/translate.
for (const css of ["style.css", "overlay.css", "avatar-anim.css"]) {
  const text = fs.readFileSync(`public/${css}`, "utf8");
  assert.match(text, /@keyframes avatar-shakeh/, `${css} : secousse H`);
  assert.match(text, /@keyframes avatar-shakev/, `${css} : secousse V`);
  const spring = text.slice(text.indexOf("@keyframes avatar-spring-pop"), text.indexOf("@media (prefers-reduced-motion"));
  assert.ok(!/transform:/.test(spring), `${css} : ressorts sans « transform »`);
  assert.match(spring, /scale:/, `${css} : ressort sur scale`);
}

// Menu des raccourcis : entrées, conflits, correspondance d'action.
const entries = SM.buildEntries({
  actions: [{ id: "mic", label: "Micro" }], actionMap: { mic: "ctrl+alt+m" },
  presets: [{ id: "p1", name: "A", shortcut: "Ctrl+Alt+M" }, { id: "p2", name: "B", shortcut: "" }],
  folders: [{ id: "f1", name: "Dossier", shortcut: "Ctrl+Alt+F" }], temps: { p2: { combo: "Ctrl+Alt+T" }, ghost: { combo: "X" } },
});
assert.equal(entries.length, 5, "action + dossier + 2 presets + 1 temp (le fantôme est ignoré)");
assert.deepEqual(SM.findConflicts(entries).get("Ctrl+Alt+M"), ["action:mic", "preset:p1"]);
assert.equal(SM.findActionByCombo({ mic: "Ctrl+Alt+M" }, "ctrl+alt+m"), "mic");
const store = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
SM.writeActions(store, { mic: "Ctrl+Alt+M" });
assert.deepEqual(SM.readActions(store), { mic: "Ctrl+Alt+M" });

// Serveur : ping assoupli + diagnostic des coupures.
const server = fs.readFileSync("server.js", "utf8");
assert.match(server, /pingTimeout: 30000/);
assert.match(server, /\/api\/diag/);
console.log("session25 : OK");
