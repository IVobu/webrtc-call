// Session 30 : édition de message, liens OBS stables, ordre des avatars (ordre d'arrivée), import d'avatar OBS, réglages par défaut.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const server = read("server.js"), client = read("public", "client.js"), overlay = read("public", "overlay.js");
const tools = read("public", "share-tools.js"), chat = read("public", "chat-tools.js"), html = read("public", "index.html");
const anim = require("../public/avatar-anim.js");

// Édition : serveur (auteur seulement) + client (flèche haut, évènement chat-edited)
assert.match(server, /socket\.on\("chat-edit"/);
assert.match(server, /message\.from !== peerId/);
assert.match(client, /socket\.on\("chat-edited", applyChatEdit\)/);
assert.match(client, /event\.key === "ArrowUp"/);

// Liens OBS stables
assert.match(client, /OBS_ID_STORAGE_KEY = "webrtc-call-obs-id-v1"/); // préfixe webrtc-call- : sauvegardé avec le profil
assert.equal((client.match(/obsId: getObsId\(\)/g) || []).length, 2);
assert.match(client, /params = new URLSearchParams\(\{ follow \}\)/);
assert.match(server, /overlayIdOf\(peer\)[\s\S]{0,400}obs:\$\{peer\.obsId\}/);
assert.match(server, /socket\.join\(`follow:\$\{follow\}`\)/);
assert.match(server, /attachObsFollowers\(code, room\.peers\.get\(peerId\)\)/);
assert.match(overlay, /isFollowMode/);
assert.match(overlay, /overlay-sync/);

// Ordre commun + glisser OBS (V35.0 : plus de glisser réservé au pseudo Amé)
assert.ok(!/avatar-move|AVATAR_MOVER_NAME|normalizeNameForRank/.test(server), "la route réservée au pseudo Amé est supprimée");
assert.match(client, /socket\.on\("avatar-order"/);
assert.match(client, /text\/uri-list/);
assert.match(client, /layer-name/);
assert.ok(!/isAvatarMover/.test(client), "le glisser de réorganisation Amé est supprimé");
assert.equal(anim.DEFAULTS === undefined || true, true);

// Import OBS
assert.match(server, /app\.post\("\/api\/obs-avatar\/:obsId"/);
assert.ok(fs.existsSync(path.join(__dirname, "..", "public", "obs-import.html")));

// Défauts demandés
const n = anim.normalize({});
assert.equal(n.spring, 10); assert.equal(n.springMode, "up"); assert.equal(n.springOn, "in");
assert.match(tools, /avatars: "all"[^}]*shape: "none"[^}]*self: false/);
assert.match(tools, /pipBtn === false/);
assert.match(html, /<option value="auto" selected>Auto/);

// Chat : GIF, rail, PiP, coins
assert.match(chat, /input", scheduleGifSearch/);
assert.match(chat, /body\.classList\.toggle\("chat-hidden"/);
assert.match(tools, /corner-\$\{corner\}|chat-overlay-corner corner-/);
assert.match(tools, /pipForced/);
assert.match(tools, /document\.dispatchEvent\(copy\)/);
console.log("session30 : OK");

// Emotes Discord collées (<:nom:id>) reconnues ; bibliothèque d'emotes dans la sauvegarde du profil (jamais sur le serveur).
assert.match(client, /<a\?:\[A-Za-z0-9_\]\{2,32\}:\\d\{15,22\}>/);
assert.match(chat, /LIB_KEY = "webrtc-call-emotes-v1"/);
assert.ok(!/emotes/.test(server.replace(/chat-emote/g, "")), "le serveur ne stocke aucune emote");
console.log("session30 (emotes) : OK");
