// V35.34 : tableau épinglé par défaut ; scène : fond partagé et verrou de l'hôte.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
assert.match(read("public", "whiteboard.js"), /getItem\(PIN_KEY\) !== "false"/, "épinglé par défaut");
assert.match(read("public", "style.css"), /\.wb-tile\.wb-pinned \{ z-index: 90000 !important; \}/);
const server = read("server.js");
assert.match(server, /scene\.locked && room\.creatorId !== peerId && scene\.tiles\.has/);
assert.ok(server.indexOf('if (room.creatorId !== peerId) return;\n    if (message.t === "bg")') > 0, "fond réservé à l'hôte");
console.log("v35-34.test.js OK (tableau épinglé, fond et verrou de scène)");
