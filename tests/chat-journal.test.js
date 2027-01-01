// V35.0 : journal du chat exportable, côté navigateur uniquement.
const assert = require("assert");
const Journal = require("../public/chat-journal.js");

const meta = { room: "abc123", roomName: "Atelier d'été", exportedAt: new Date("2026-11-30T12:34:56").getTime() };
const entries = [
  { id: "m1", time: new Date("2026-11-30T12:00:00").getTime(), kind: "message", name: "Alice", text: "Bonjour", attachments: [] },
  { id: "m2", time: new Date("2026-11-30T12:01:00").getTime(), kind: "message", name: "Bob", text: "Salut", private: true, to: "Alice", edited: true, attachments: [{ name: "photo.png", type: "image/png", size: 42, image: true }] },
  { id: "", time: new Date("2026-11-30T12:02:00").getTime(), kind: "system", name: "Système", text: "Charlie a rejoint la salle", attachments: [] },
  { id: "m3", time: new Date("2026-11-30T12:03:00").getTime(), kind: "message", name: "Alice", text: "", attachments: [{ name: "notes.txt", type: "text/plain", size: 1200, image: false }] },
  { id: "m4", time: Date.now(), kind: "message", name: "Bob", text: "", attachments: [] },
  { id: "m5", time: Date.now(), kind: "message", name: "Bob", text: "  lignes\r\npropres  ", attachments: [{ name: "  ", size: 1 }] },
];

const built = Journal.build(entries, meta);
assert.equal(built.app, "webrtc-call-chat-journal");
assert.equal(built.room, "abc123");
assert.equal(built.roomName, "Atelier d'été");
assert.equal(built.entries.length, 5, "le message vide est écarté, la pièce jointe sans nom aussi");
assert.equal(built.entries[1].private, true);
assert.equal(built.entries[1].to, "Alice");
assert.equal(built.entries[1].edited, true);
assert.equal(built.entries[1].attachments[0].image, true);
assert.equal(built.entries[4].text, "lignes\npropres", "retours Windows normalisés");

const text = Journal.toText(entries, meta);
assert.match(text, /WebRTC Call — Journal du chat/);
assert.match(text, /Salle : Atelier d'été \(abc123\)/);
assert.match(text, /Alice : Bonjour/);
assert.match(text, /Bob → Alice \(modifié\) : Salut/);
assert.match(text, /\[image\] photo\.png \(42 octets\)/);
assert.match(text, /Charlie a rejoint la salle/);
assert.match(text, /\[fichier\] notes\.txt \(1200 octets\)/);

const json = JSON.parse(Journal.toJson(entries, meta));
assert.equal(json.entries.length, 5);
assert.equal(json.entries[1].attachments[0].name, "photo.png");
assert.equal(json.version, 1);

const txtFile = Journal.exportFile(entries, meta, "txt");
assert.equal(txtFile.mime, "text/plain;charset=utf-8");
assert.match(txtFile.name, /^journal-chat-Atelier-d-ete-\d{8}-\d{4}\.txt$/);
assert.equal(txtFile.body, text);
const jsonFile = Journal.exportFile(entries, meta, "json");
assert.equal(jsonFile.mime, "application/json;charset=utf-8");
assert.match(jsonFile.name, /\.json$/);
assert.deepStrictEqual(JSON.parse(jsonFile.body), json);

// Aucune fonction ne doit dépendre d'un serveur : le module est purement local.
assert.ok(!JSON.stringify(Object.keys(Journal)).includes("fetch"));
assert.ok(!Journal.toText([], {}).includes("undefined"));

console.log("chat-journal.test.js OK");
