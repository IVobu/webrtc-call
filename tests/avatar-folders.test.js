const assert = require("node:assert/strict");
global.AvatarShortcuts = require("../public/avatar-shortcuts.js");
const F = require("../public/avatar-folders.js");

const mk = (id, shortcut = "") => ({ id, name: id, shortcut });
// Les raccourcis se donnent APRÈS le rangement en dossiers (hors dossier, « 1 » serait global donc unique).
let presets = [mk("chat"), mk("chat-triste"), mk("chat-heureux"), mk("chien"), mk("chien-heureux"), mk("chien-triste"), mk("solo", "5")];
const give = (id, combo) => {
  assert.equal(F.findConflict(state, presets, { kind: "preset", id }, combo), null, `${id} peut prendre ${combo}`);
  presets.find((p) => p.id === id).shortcut = combo;
};
let state = F.emptyState();

// Glisser un avatar SUR un autre : crée un dossier
let r = F.dropOnPreset(state, presets, "chat-triste", "chat", "Chat");
state = r.state;
assert.equal(state.folders.length, 1);
assert.deepEqual(state.folders[0].presetIds.sort(), ["chat", "chat-triste"]);
r = F.dropOnPreset(state, presets, "chat-heureux", "chat");
state = r.state;
assert.equal(state.folders.length, 1, "déposer sur un avatar déjà en dossier le range dans ce dossier");
assert.equal(state.folders[0].presetIds.length, 3);
const chatId = state.folders[0].id;

// Deuxième dossier : « 1 » et « 2 » réutilisés sans conflit
r = F.dropOnPreset(state, presets, "chien-heureux", "chien", "Chien");
state = r.state;
r = F.dropOnPreset(state, presets, "chien-triste", "chien");
state = r.state;
assert.equal(state.folders.length, 2);
const chienId = state.folders[1].id;
give("chat-triste", "1"); give("chat-heureux", "2");
give("chien-heureux", "1"); give("chien-triste", "2");

// Un seul dossier actif : seuls ses raccourcis répondent
assert.equal(F.resolve(state, presets, "1"), null, "aucun dossier actif : « 1 » (dans un dossier) ne répond pas");
assert.equal(F.resolve(state, presets, "5").preset.id, "solo", "aucun dossier actif : l'avatar hors dossier répond");
state = F.setActiveFolder(state, chatId);
assert.equal(F.resolve(state, presets, "1").preset.id, "chat-triste");
assert.equal(F.resolve(state, presets, "2").preset.id, "chat-heureux");
state = F.setActiveFolder(state, chienId);
assert.equal(F.resolve(state, presets, "1").preset.id, "chien-heureux");
assert.equal(F.resolve(state, presets, "2").preset.id, "chien-triste");
assert.equal(F.resolve(state, presets, "5"), null, "un dossier actif désactive les avatars hors dossier");

// Conflits : hors dossier et dossier ne sont jamais actifs ensemble → « 1 » est permis hors dossier
assert.equal(F.findConflict(state, presets, { kind: "preset", id: "solo" }, "1"), null);
assert.equal(F.findConflict(state, presets, { kind: "preset", id: "chat" }, "9"), null);
// Même dossier : « 1 » déjà pris par chien-heureux pour chien-triste
assert.ok(F.findConflict(state, presets, { kind: "preset", id: "chien-triste" }, "1"));
// Raccourci de dossier : toujours actif, il entre en conflit avec TOUT autre raccourci
assert.ok(F.findConflict(state, presets, { kind: "folder", id: chatId }, "5"), "« 5 » est pris par un avatar hors dossier");
assert.ok(F.findConflict(state, presets, { kind: "folder", id: chatId }, "1"), "« 1 » est pris par un avatar de dossier");
assert.ok(F.findConflict(state, presets, { kind: "preset", id: "solo" }, "1") === null);

// Raccourci d'un dossier : répond même quand un autre dossier est actif ; activer / désactiver géré par le client
let fr = F.setFolderShortcut(state, presets, chatId, "F9");
assert.equal(fr.conflict, null);
state = fr.state;
assert.equal(F.getFolder(state, chatId).shortcut, "F9");
assert.equal(F.resolve(state, presets, "F9").type, "folder", "le raccourci du dossier répond (dossier Chien actif)");
assert.equal(F.resolve(state, presets, "F9").folder.id, chatId);
fr = F.setFolderShortcut(state, presets, chienId, "F9");
assert.ok(fr.conflict && fr.conflict.kind === "folder", "deux dossiers ne partagent pas un raccourci");
fr = F.setFolderShortcut(state, presets, chienId, "5");
assert.ok(fr.conflict, "un raccourci de dossier ne peut pas reprendre celui d'un avatar");
assert.equal(F.findConflict(state, presets, { kind: "preset", id: "solo" }, "F9").kind, "folder", "un avatar ne peut pas reprendre un raccourci de dossier");
assert.equal(F.findConflict(state, presets, { kind: "preset", id: "chat" }, "F9").kind, "folder");
state = F.setFolderShortcut(state, presets, chatId, "").state;
assert.equal(F.getFolder(state, chatId).shortcut, "", "raccourci de dossier retiré");
state = F.setFolderShortcut(state, presets, chatId, "F9").state;
assert.equal(F.sanitize({ folders: [{ id: "a", shortcut: "F9", presetIds: [] }, { id: "b", shortcut: "F9", presetIds: [] }] }).folders.map((f) => f.shortcut).join("|"), "F9|", "pas de raccourci de dossier en double");

// Déplacer un avatar vers un dossier où son raccourci est déjà pris : raccourci retiré
presets.push(mk("chat-fou", "1"));
let moved = F.movePreset(state, presets, "chat-fou", chatId);
assert.equal(moved.cleared, "1");
assert.equal(presets.find((p) => p.id === "chat-fou").shortcut, "");
state = moved.state;

// Sortir un avatar du dossier : « 1 » n'existe pas hors dossier (celui du dossier Chien est dans un autre dossier) → conservé
moved = F.movePreset(state, presets, "chat-triste", "");
assert.equal(moved.cleared, "", "« 1 » ne gêne pas hors dossier");
assert.equal(presets.find((p) => p.id === "chat-triste").shortcut, "1");
state = moved.state;
// Mais sortir un avatar dont le raccourci est celui d'un dossier : retiré
presets.find((p) => p.id === "chat-heureux").shortcut = "F9";
moved = F.movePreset(state, presets, "chat-heureux", "");
assert.equal(moved.cleared, "F9", "F9 est le raccourci du dossier Chat : toujours actif, donc conflit");
state = moved.state;
presets.find((p) => p.id === "chat-heureux").shortcut = "";

// Suppression d'un dossier
const del = F.deleteFolder(state, presets, chienId);
assert.equal(del.state.folders.length, 1);
assert.equal(del.state.activeFolderId, "", "le dossier actif supprimé n'est plus actif");

// Nettoyage des avatars supprimés + sanitize
const pruned = F.prune(state, ["chat"]);
assert.deepEqual(pruned.folders[0].presetIds, ["chat"]);
assert.deepEqual(F.sanitize({ folders: [{ id: "a", presetIds: ["x", "x"] }, { id: "b", presetIds: ["x"] }] }).folders.map((f) => f.presetIds), [["x"], []], "un avatar n'est que dans un dossier");
const store = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
F.write(store, state);
assert.equal(F.read(store).folders[0].id, chatId);
console.log("avatar-folders.test.js : OK");
