// V34.8 : indicateur de chargement du profil, focus du chat sans défilement, bouton Raccourcis visible.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const sync = read("public", "profile-sync.js");
for (const re of [/function setBusy\(text\)/, /id = "profile-busy"/, /Chargement du fichier de profil en cours/, /Création du fichier de profil en cours/,
  /linkExisting = withBusy\(/, /createNew = withBusy\(/]) assert.match(sync, re, String(re));
assert.ok(!/restoreFromServer/.test(sync), "la récupération serveur doit avoir disparu");
new Function(sync);
const client = read("public", "client.js");
assert.ok(!/^\s*chatInput\.focus\(\);/m.test(client), "chatInput.focus() sans preventScroll");
assert.ok((client.match(/chatInput\.focus\(\{ preventScroll: true \}\)/g) || []).length >= 1);
assert.match(read("public", "chat-tools.js"), /input\.focus\(\{ preventScroll: true \}\)/);
assert.match(read("public", "index.html"), /id="open-shortcuts-quick"/);
assert.match(read("public", "shortcuts-menu.js"), /open-shortcuts-quick/);
assert.ok(fs.existsSync(path.join(__dirname, "..", "docs", "backlog-v35.md")), "backlog V35");
console.log("v34-8.test.js OK");
