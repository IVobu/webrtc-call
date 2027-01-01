// V35.0 : départ fiable depuis un téléphone (sendBeacon) + jeton par participant.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const server = read("server.js");
const client = read("public", "client.js");
const mobile = read("public", "mobile.js");
const css = read("public", "mobile.css");

assert.match(server, /leaveToken: crypto\.randomBytes\(16\)\.toString\("hex"\)/);
assert.match(server, /leaveToken,\s+messages:/);
assert.match(server, /app\.post\("\/api\/leave"/);
assert.match(server, /req\.query\.token/);
assert.match(server, /finalizePeerLeave\(foundCode, foundPeer\.id\)/);
assert.match(server, /\/\^\[a-f0-9\]\{32\}\$\//);

assert.match(client, /let leaveToken = ""/);
assert.match(client, /leaveToken = typeof response\.leaveToken === "string"/);
assert.match(client, /function sendLeaveBeacon\(\)/);
assert.match(client, /navigator\.sendBeacon\(url\)/);
assert.match(client, /fetch\(url, \{ method: "POST", keepalive: true \}\)/);
assert.match(client, /"pagehide"[\s\S]{0,220}sendLeaveBeacon\(\)/);
assert.match(client, /"beforeunload"[\s\S]{0,120}preventDefault\(\)/);
assert.match(client, /leaveToken = ""; \/\/ une seule balise par entrée en salle/);

assert.match(mobile, /explainNoDisplayCapture/);
assert.match(mobile, /navigator\.mediaDevices\.getDisplayMedia/);
assert.match(mobile, /partage d'écran n'est pas possible/i);
assert.match(mobile, /getAttribute\("aria-pressed"\) !== "true"/, "le repli caméra ne coupe pas une caméra déjà active");
assert.match(css, /no-display-capture #optimize-shares-btn/);
assert.ok(!/no-display-capture #screen-btn/.test(css), "le bouton reste visible pour expliquer la limite");

console.log("leave-beacon.test.js OK");
