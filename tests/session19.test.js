"use strict";
// Session 19 : raccourcis de dossier (toujours actifs), portées des raccourcis d'avatars, emojis de salle et de profil autorisés.
const assert = require("node:assert/strict");
const fs = require("node:fs");

global.AvatarShortcuts = require("../public/avatar-shortcuts.js");
const F = require("../public/avatar-folders.js");

const js = fs.readFileSync("public/client.js", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");
const css = fs.readFileSync("public/style.css", "utf8");
const presetsJs = fs.readFileSync("public/avatar-presets.js", "utf8");

// 1. Portées : dossier actif => seuls ses avatars (+ raccourcis de dossier) ; aucun dossier actif => avatars hors dossier (+ raccourcis de dossier)
{
  const mk = (id, shortcut = "") => ({ id, name: id, shortcut });
  const presets = [mk("a"), mk("b"), mk("c"), mk("d"), mk("hors", "1"), mk("hors2", "2")];
  let state = F.dropOnPreset(F.emptyState(), presets, "b", "a", "Un").state;
  const unId = state.folders[0].id;
  state = F.dropOnPreset(state, presets, "d", "c", "Deux").state;
  const deuxId = state.folders[1].id;
  // « 1 » et « 2 » sont déjà pris hors dossier, mais ne gênent pas dans un dossier (jamais actifs ensemble)
  for (const [id, combo] of [["a", "1"], ["b", "2"], ["c", "1"], ["d", "2"]]) {
    assert.equal(F.findConflict(state, presets, { kind: "preset", id }, combo), null, `${id} peut prendre ${combo}`);
    presets.find((p) => p.id === id).shortcut = combo;
  }
  // Deux avatars d'un même dossier / d'un même niveau hors dossier : conflit
  assert.ok(F.findConflict(state, presets, { kind: "preset", id: "b" }, "1"), "même dossier : conflit");
  assert.ok(F.findConflict(state, presets, { kind: "preset", id: "hors2" }, "1"), "tous deux hors dossier : conflit");
  // Raccourcis de dossier
  state = F.setFolderShortcut(state, presets, unId, "F1").state;
  state = F.setFolderShortcut(state, presets, deuxId, "F2").state;
  // Aucun dossier actif : hors dossier répond, dossier non
  assert.equal(F.resolve(state, presets, "1").preset.id, "hors");
  assert.equal(F.resolve(state, presets, "2").preset.id, "hors2");
  // Dossier Un actif : seuls ses avatars répondent
  state = F.setActiveFolder(state, unId);
  assert.equal(F.resolve(state, presets, "1").preset.id, "a", "« 1 » = avatar du dossier actif, pas l'avatar hors dossier");
  assert.equal(F.resolve(state, presets, "2").preset.id, "b");
  // Dossier Un actif : ses raccourcis de dossier et ceux des autres restent actifs
  assert.deepEqual([F.resolve(state, presets, "F1").type, F.resolve(state, presets, "F2").type], ["folder", "folder"]);
  // Dossier Deux actif : avatars de Un désactivés
  state = F.setActiveFolder(state, deuxId);
  assert.equal(F.resolve(state, presets, "1").preset.id, "c");
  // Désactivé : le raccourci de dossier réactive uniquement le dossier, les avatars du dossier ne répondent plus
  state = F.setActiveFolder(state, "");
  assert.equal(F.resolve(state, presets, "1").preset.id, "hors", "dossier désactivé : « 1 » = avatar hors dossier");
  assert.equal(F.resolve(state, presets, "F2").folder.id, deuxId);
  // Un raccourci de dossier ne peut jamais reprendre un raccourci d'avatar, ni l'inverse
  assert.ok(F.findConflict(state, presets, { kind: "folder", id: unId }, "1"));
  assert.ok(F.findConflict(state, presets, { kind: "preset", id: "a" }, "F2"));
  // Supprimer un dossier : ses avatars deviennent hors dossier ; « 1 » de a entre en conflit avec « hors » : retiré
  const del = F.deleteFolder(state, presets, unId);
  assert.deepEqual(del.cleared.map((entry) => entry.id).sort(), ["a", "b"], "raccourcis en conflit avec les avatars hors dossier : supprimés");
}

// 2. Interface : raccourci de dossier dans la fenêtre des avatars, bascule dans l'appel
assert.match(presetsJs, /folders\.setFolderShortcut\(folderState, presets, folder\.id, check\.combo\)/, "le dossier a de nouveau un bouton de raccourci");
assert.match(presetsJs, /ap-folder-shortcut-clear/);
assert.match(presetsJs, /conflict\.kind === "folder"/, "message de conflit avec un dossier");
assert.match(js, /hit\.type === "folder"/, "le raccourci de dossier est géré dans l'appel");
assert.match(js, /setActiveAvatarFolder\(wasActive \? "" : hit\.folder\.id\)/, "même raccourci : active puis désactive le dossier");

assert.match(presetsJs, /active\.className = "ap-folder-active"/, "le bouton Activer / Dossier actif reste dans l'en-tête de dossier");
assert.match(presetsJs, /Raccourcis du dossier/, "bouton « Raccourcis du dossier »");

// 3. Emojis autorisés : salle et profils
assert.match(html, /id="room-emoji"/);
assert.match(css, /\.room-emoji \{/);
assert.match(js, /const ROOM_NAME_EMOJIS = \[/);
assert.match(js, /roomEmoji\.textContent = display\.emoji/);
assert.match(js, /const DEFAULT_AVATAR_EMOJIS = \[/);
assert.match(js, /emoji: DEFAULT_AVATAR_EMOJIS\[hash % DEFAULT_AVATAR_EMOJIS\.length\]/, "avatar par défaut : emoji animal");
{
  const count = (name) => js.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`))[1].match(/"[^"]+"/g).length;
  const rooms = count("ROOM_NAME_EMOJIS");
  const animals = count("ROOM_NAME_ANIMALS");
  assert.equal(rooms, animals, "un emoji par animal de salle");
}

// 4. Un nouveau partage arrive au premier plan (sauf si un partage est en plein écran)
{
  const reg = js.slice(js.indexOf("function registerShareTile("), js.indexOf("function forgetShareTile("));
  assert.match(reg, /const isNewShare = !shareLayouts\.has\(key\) && \/\^\(remote\|local\)-\/\.test\(key\);/, "nouveau = pas encore de disposition mémorisée, partage distant ou local");
  assert.match(reg, /applySharePriorityZIndices\(\);\s*if \(isNewShare && !maximizedShareTile\) bringShareTileToFront\(tile\);/, "premier plan après le calcul des priorités");
}

// 5. Limite de réorganisation visible : un rectangle englobe chaque groupe d'avatars (grille et menu déroulant)
assert.match(js, /const framed = !recentOnly && groups\.length > 1;/, "rectangles seulement s'il y a plusieurs groupes");
assert.match(js, /frame\.className = "avatar-preset-group"/);
assert.match(js, /frame\.className = "preset-dropdown-group"/);
assert.match(js, /classList\.toggle\("reorder-locked", \(frame\.dataset\.groupId \|\| ""\) !== presetReorder\.group\)/, "autres groupes grisés pendant le glissé");
assert.match(css, /\.avatar-preset-group \{[^}]*border: 1px solid/);
assert.match(css, /\.preset-dropdown-group \{[^}]*border: 1px solid/);
assert.match(css, /body\.reordering-presets \.reorder-locked[^{]*\{ cursor: not-allowed !important; \}/);

console.log("session19 : OK");
