const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const create = require("../obs-names");

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "obs-")), "n.json");
const a = "a".repeat(24), b = "b".repeat(24);
assert.strictEqual(create(file)("Hynomy", a, () => false), a);
assert.strictEqual(create(file)(" hynomy ", b, () => false), a, "même pseudo : même clé après redémarrage");
assert.strictEqual(create(file)("Hynomy", b, () => true), b, "homonyme présent : clé propre");
assert.strictEqual(create(file)("Anonyme 3", b, () => false), b);
console.log("v36-21 OK");
