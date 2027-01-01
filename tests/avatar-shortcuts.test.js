const assert = require("node:assert/strict");
const S = require("../public/avatar-shortcuts.js");

// Disposition-indépendant : on lit event.code, pas event.key
assert.equal(S.comboFromEvent({ code: "Digit1", ctrlKey: true, altKey: true }), "Ctrl+Alt+1");
assert.equal(S.comboFromEvent({ code: "KeyQ", altKey: true, shiftKey: true }), "Alt+Shift+Q");
assert.equal(S.comboFromEvent({ code: "ControlLeft", ctrlKey: true }), "", "un modificateur seul n'est pas un raccourci");
assert.equal(S.comboFromEvent({ code: "Space", altKey: true }), "Alt+Space", "Espace est accepté avec un modificateur");
assert.equal(S.comboFromEvent({ code: "ShiftLeft", shiftKey: true }), "");

assert.equal(S.normalize("alt + ctrl + a"), "Ctrl+Alt+A");
assert.equal(S.normalize(""), "");
assert.equal(S.normalize("Ctrl+A+B"), "");

assert.equal(S.validate("Ctrl+Alt+1").ok, true);
assert.equal(S.validate("Alt+F9").ok, true);
assert.equal(S.validate("Ctrl+Shift+5").ok, true);
assert.equal(S.validate("1").ok, true, "touche seule autorisée (ignorée pendant la saisie dans un champ)");
assert.equal(S.validate("Shift+3").ok, true);
assert.equal(S.validate("F5").ok, false, "F5 recharge la page");
assert.equal(S.validate("Ctrl+C").ok, false, "Ctrl+lettre est réservé au navigateur");
assert.equal(S.validate("Ctrl+Shift+T").ok, false, "réservé par le navigateur");
assert.equal(S.validate("Alt+F4").ok, false);

// Session 6 : toute touche, seule ou combinée (flèches, ponctuation, pavé numérique, F13+…)
assert.equal(S.comboFromEvent({ code: "ArrowUp" }), "ArrowUp");
assert.equal(S.comboFromEvent({ code: "Backquote", shiftKey: true }), "Shift+Backquote");
assert.equal(S.comboFromEvent({ code: "NumpadAdd" }), "NumpadAdd");
assert.equal(S.comboFromEvent({ code: "Tab" }), "", "Tab n'est jamais un raccourci");
assert.equal(S.comboFromEvent({ code: "Escape" }), "", "Échap annule la capture");
assert.equal(S.validate("ArrowLeft").ok, true);
assert.equal(S.validate("Ctrl+ArrowUp").ok, true);
assert.equal(S.validate("PageDown").ok, true);
assert.equal(S.validate("Num5").ok, true);
assert.equal(S.validate("F13").ok, true);
assert.equal(S.validate("Space").ok, false, "Espace seule active les boutons");
assert.equal(S.validate("Alt+Space").ok, true);
assert.equal(S.validate("Ctrl+Shift+Enter").ok, true);

const presets = [
  { id: "a", name: "Calme", shortcut: "Ctrl+Alt+1" },
  { id: "b", name: "Joyeux", shortcut: "ctrl+alt+2" },
  { id: "c", name: "Sans" },
];
assert.equal(S.findConflict(presets, "c", "Ctrl+Alt+1").id, "a");
assert.equal(S.findConflict(presets, "a", "Ctrl+Alt+1"), null, "un preset ne rentre pas en conflit avec lui-même");
assert.equal(S.findPresetByCombo(presets, "Ctrl+Alt+2").name, "Joyeux");
assert.equal(S.findPresetByCombo(presets, "Ctrl+Alt+9"), null);
assert.equal(S.suggest(presets, "c"), "Ctrl+Alt+3");

assert.equal(S.isTypingTarget({ tagName: "INPUT" }), true);
assert.equal(S.isTypingTarget({ tagName: "DIV", isContentEditable: true }), true);
assert.equal(S.isTypingTarget({ tagName: "BUTTON" }), false);
assert.equal(S.isTypingTarget({ tagName: "TEXTAREA" }, { ctrlKey: true, altKey: true }), true, "zone de texte : toujours ignorée");
assert.equal(S.isTypingTarget({ tagName: "INPUT", type: "text" }, { ctrlKey: true, altKey: true }), true, "champ texte : toujours ignoré");
// Curseur / case à cocher / liste cliqués gardent le focus : un raccourci avec Ctrl/Alt doit quand même passer.
for (const tag of [{ tagName: "INPUT", type: "range" }, { tagName: "INPUT", type: "checkbox" }, { tagName: "SELECT" }]) {
  assert.equal(S.isTypingTarget(tag, { ctrlKey: true, altKey: true }), false, `${tag.tagName}/${tag.type || ""} + Ctrl+Alt`);
  assert.equal(S.isTypingTarget(tag, { ctrlKey: false }), true, `${tag.tagName}/${tag.type || ""} touche seule : appartient au contrôle`);
}

console.log("avatar-shortcuts : OK");
