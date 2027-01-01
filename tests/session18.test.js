"use strict";
// Session 18 : dossiers, réorganisation, icônes unies, cadenas de salle, textes retirés (règles de raccourcis des dossiers revues en session 19),
// réorganisation des avatars de Réglages (clic molette), icônes unies, cadenas de salle, textes retirés.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

global.AvatarShortcuts = require("../public/avatar-shortcuts.js");
const F = require("../public/avatar-folders.js");

const js = fs.readFileSync("public/client.js", "utf8");
const css = fs.readFileSync("public/style.css", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");
const presetsHtml = fs.readFileSync("public/avatar-presets.html", "utf8");
const presetsJs = fs.readFileSync("public/avatar-presets.js", "utf8");
const syncJs = fs.readFileSync("public/profile-sync.js", "utf8");

function slice(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert(start >= 0, `marqueur introuvable : ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert(end > start, `marqueur introuvable : ${endMarker}`);
  return source.slice(start, end);
}

// 1. Suppression d'un dossier : les raccourcis en conflit avec un raccourci externe sont supprimés
// (les règles de portée complètes sont testées dans session19.test.js)
{
  const mk = (id, shortcut = "") => ({ id, name: id, shortcut });
  const presets = [mk("a"), mk("b"), mk("c"), mk("d"), mk("solo", "7")];
  let state = F.emptyState();
  state = F.dropOnPreset(state, presets, "b", "a", "Un").state;
  const unId = state.folders[0].id;
  state = F.dropOnPreset(state, presets, "d", "c", "Deux").state;
  const deuxId = state.folders[1].id;
  presets.find((p) => p.id === "a").shortcut = "1";
  presets.find((p) => p.id === "c").shortcut = "2";
  state = F.setActiveFolder(state, unId);
  presets.push(mk("ext", "2"));
  const del = F.deleteFolder(state, presets, deuxId);
  assert.deepEqual(del.cleared.map((entry) => entry.id), ["c"], "raccourci en conflit avec un raccourci externe : supprimé");
  assert.equal(presets.find((p) => p.id === "c").shortcut, "");
  assert.equal(presets.find((p) => p.id === "ext").shortcut, "2", "l'avatar externe garde son raccourci");
  const del2 = F.deleteFolder(del.state, presets, unId);
  assert.equal(del2.cleared.length, 0);
  assert.equal(presets.find((p) => p.id === "a").shortcut, "1");
}

// 2. Interface des dossiers : plus d'explication, icône unie
assert(!/ap-folders-hint|Dossiers : glisse/.test(presetsHtml), "explication des dossiers retirée");
assert(!/raccourcis actifs|Activer ses raccourcis|raccourcis toujours actifs/.test(presetsJs + js), "textes explicatifs des dossiers retirés");
assert.match(presetsJs, /changedShortcuts\(snapshot\)/, "les raccourcis retirés en rangeant un avatar sont enregistrés");

// 3. Affichage de la bibliothèque : « Une seule rangée » retirée, réglages rétractables
assert(!/value="row"|Une seule rangée/.test(presetsHtml));
assert.match(presetsHtml, /<details class="ap-view-details" id="ap-view-details">[\s\S]*<section class="ap-view-options"[\s\S]*<\/section>\s*<\/details>/);
assert.match(presetsJs, /stored\.mode === "row" \? "grid"/, "un ancien réglage « rangée » devient « grille »");
assert(!/ap-mode-row/.test(fs.readFileSync("public/avatar-presets.css", "utf8")));

// 4. Réorganisation des avatars de Réglages (clic molette)
{
  const code = slice(js, "function sortPresetsByOrder(", "// Réécrit l'ordre complet") + slice(js, "// Déplace `sourceId`", "function mergeGroupOrder") + slice(js, "function mergeGroupOrder", "\n}\n") + "\n}\n";
  const context = {};
  vm.runInNewContext(`${code}; this.api = { sortPresetsByOrder, moveIdTo, mergeGroupOrder };`, context);
  const { sortPresetsByOrder, moveIdTo, mergeGroupOrder } = context.api;
  const presets = ["a", "b", "c", "d"].map((id) => ({ id }));
  assert.deepEqual(sortPresetsByOrder(presets, []).map((p) => p.id), ["a", "b", "c", "d"], "sans ordre : bibliothèque");
  assert.deepEqual(sortPresetsByOrder(presets, ["c", "a"]).map((p) => p.id), ["c", "a", "b", "d"], "inconnus à la suite, dans l'ordre d'origine");
  assert.deepEqual(moveIdTo(["a", "b", "c", "d"], "a", "c"), ["b", "c", "a", "d"], "vers la droite : après la cible");
  assert.deepEqual(moveIdTo(["a", "b", "c", "d"], "d", "b"), ["a", "d", "b", "c"], "vers la gauche : avant la cible");
  assert.deepEqual(moveIdTo(["a", "b"], "a", "zzz"), ["a", "b"]);
  assert.deepEqual(mergeGroupOrder(["a", "x", "b", "y", "c"], ["c", "a", "b"]), ["c", "x", "a", "y", "b"], "les autres avatars ne bougent pas");
}
assert.match(js, /event\.button !== 1/, "clic molette");
assert.match(js, /SETTINGS_PRESET_ORDER_KEY = "webrtc-call-settings-preset-order-v1"/, "ordre mémorisé (synchronisé avec le profil)");
assert.match(js, /sortPresetsByOrder\(avatarPresets/, "l'ordre choisi est appliqué à l'affichage");

// 5. Icônes unies : plus d'emoji coloré dans l'interface, sauf l'emoji de la salle et ceux des profils (session 19)
{
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26F5}\u{26F7}-\u{26FF}\uFE0F]/u; // ✕ et ⛶ sont des glyphes unis : autorisés
  for (const [name, source] of Object.entries({ "client.js": js, "index.html": html, "avatar-presets.js": presetsJs, "avatar-presets.html": presetsHtml })) {
    source.split("\n").forEach((line, index) => {
      const hit = line.match(emoji);
      if (hit && !/^\s*\/\//.test(line) && !/ROOM_NAME_EMOJIS|DEFAULT_AVATAR_EMOJIS|room-emoji|roomEmoji|emoji: "🔒"/.test(line)) assert.fail(`${name}:${index + 1} contient un emoji (${hit[0]})`);
    });
  }
  assert.match(js, /const UI_ICONS = \{/);
  assert.match(js, /setUiIcon\(muteButton, "volume"\)/);
  assert.match(js, /setUiIcon\(whisperButton, "whisper"\)/);
}

// 6. Cadenas de salle : un seul cadenas dans le détail de la salle, plus de case ni d'explication
assert.match(html, /id="room-lock-btn"/);
assert(!/room-lock-toggle|room-lock-hint|Verrouiller la salle \(/.test(html), "case et explication du verrouillage retirées");
assert(!/room-lock-toggle|room-lock-hint/.test(js));
assert.match(js, /setUiIcon\(button, roomLocked \? "lock" : "lockOpen"\)/);
assert.match(js, /requestRoomLock\(!roomLocked\)/);
assert(/id="room-emoji"/.test(html) && /roomEmoji\.textContent = display\.emoji/.test(js), "emoji de la salle autorisé (session 19)");
const roomDetails = slice(html, 'id="room-details"', "</details>");
assert(roomDetails.includes('id="room-lock-btn"'), "le cadenas est dans le détail de la salle (clic sur son nom)");

// 7. Participants : muet à côté de l'œil et du murmure, expulsion dans les réglages à côté du lien OBS individuel
{
  const row = slice(js, "function createParticipantRow(", "function ensureLocalParticipantRow");
  assert.match(row, /actions\.append\(shareEye, camEye, whisperButton, muteButton\);/);
  assert.match(row, /menu\.append\(kickButton\);/);
  assert(row.indexOf("menu.append(ownOverlayButton)") < row.indexOf("menu.append(kickButton)"), "l'expulsion suit le lien OBS individuel");
  assert(!/actions\.append\([^)]*kickButton/.test(row), "plus d'expulsion dans la ligne d'actions");
}
assert(!/\.participant-whisper-btn \{\s*width: 100%/.test(css), "le murmure n'occupe plus toute la largeur");
assert.match(css, /\.participant-actions > button \{ flex: 0 0 22px; width: 22px; height: 22px;/, "icônes d'action de même taille (22 px, comme la poignée de redimensionnement)");
assert.match(css, /\.share-resize-handle \{[^}]*width: 22px;[^}]*height: 22px;/);

// 8. Textes retirés
assert(!/Ces trois filtres ne modifient/.test(html));
assert(!/Les liens d'appel et OBS donnent accès/.test(html));
assert(!/État du navigateur/.test(js));

// 9. Notification de début restaurée (fichier local uniquement, mode manuel inclus)
assert.match(syncJs, /const visible = Boolean\(readOnlyNotice\) \|\| state\.mode === "error" \|\| \(!bannerDismissed && \(localPrompt \|\| manualPrompt\)\);/);

console.log("session18 : OK");
