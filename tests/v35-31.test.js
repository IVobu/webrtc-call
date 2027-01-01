// V35.31 : garde-fous du parcours d'autorisation validé (voir docs/AUTORISATIONS-FICHIER.md), tableau à 15 %, fenêtrage.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const sync = read("public", "profile-sync.js");
const body = (name) => {
  const start = sync.indexOf("async function " + name + "(");
  assert.ok(start >= 0, name + " introuvable");
  return sync.slice(start, sync.indexOf("\n    }\n", start));
};
assert.match(body("linkExisting"), /showOpenFilePicker/);
assert.doesNotMatch(body("linkExisting"), /showSaveFilePicker\(/, "« Retrouver » garde la fenêtre Ouvrir");
assert.match(body("adoptHandle"), /requestPermission\(\{ mode: "readwrite" \}\)/);
assert.match(body("adoptHandle"), /syncFromFile\(\{ readOnly: true \}\)/, "le profil se charge sans droit d'écriture");
assert.doesNotMatch(body("adoptHandle"), /persist/, "persist() jamais en même temps que l'écriture");

const board = read("public", "whiteboard.js");
assert.match(board, /opacity\.value = "15"/);
assert.match(board, /\n  opacity\.oninput\(\);/, "l'opacité par défaut doit être appliquée au démarrage");

// V35.33 : plus de fenêtrage tuile par tuile ; toute la zone des partages part dans une fenêtre du navigateur.
assert.ok(!fs.existsSync(path.join(__dirname, "..", "public", "share-float.js")));
assert.doesNotMatch(read("public", "index.html"), /share-float/);
const tools = read("public", "share-tools.js");
assert.match(tools, /window\.open\("", "webrtc-call-shares-window"/);
assert.match(tools, /mountStage\(win, "window"\)/);
console.log("v35-31.test.js OK (autorisations, tableau 15 %, partages en fenêtre)");
