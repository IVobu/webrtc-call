// V35.0 : glisser un avatar de l'appel vers OBS crée directement une source navigateur.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const client = read("public", "client.js");
const server = read("server.js");
const overlay = read("public", "overlay.js");
const obsImport = read("public", "obs-import.html");
const css = read("public", "style.css");

assert.match(client, /function obsSourceLinkFor\(peerId\)/);
assert.match(client, /url\.searchParams\.set\("layer-name"/);
assert.match(client, /url\.searchParams\.set\("layer-width"/);
assert.match(client, /url\.searchParams\.set\("layer-height"/);
assert.match(client, /setData\("text\/uri-list", link\)/);
assert.match(client, /setData\("text\/plain", link\)/);
assert.match(client, /\.avatar-tile/);
assert.match(client, /refreshObsDraggableTiles/);
assert.match(client, /tile\.draggable = Boolean\(id/);
assert.match(client, /dragging-to-obs/);
assert.ok(!/isAvatarMover/.test(client), "l'ancien glisser réservé au pseudo Amé est supprimé");
assert.ok(!/avatar-move|AVATAR_MOVER_NAME/.test(server), "la route serveur réservée au pseudo Amé est supprimée");
assert.ok(!/Amé/.test(overlay), "l'overlay ne mentionne plus le glisser réservé au pseudo Amé");
assert.ok(!/text\/x-avatar-move/.test(client), "l'ancien MIME interne est supprimé");
assert.ok(!/application\/x-wrtc-avatar/.test(client), "OBS attend une URL, pas un MIME interne");
assert.match(css, /avatar-tile\[draggable="true"\]/);
assert.match(obsImport, /glisser|Glisser|OBS/i);

console.log("obs-drag.test.js OK");
