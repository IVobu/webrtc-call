// V34.11 : sons de salle imposés par le créateur (arrivée, départ, notification).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const RoomSounds = require("../public/room-sounds.js");

const ok = "data:audio/mpeg;base64,SUQzAwAAAAAA";
assert.deepStrictEqual(RoomSounds.KINDS, ["join", "leave", "notify"]);
assert.ok(RoomSounds.isValid(ok) && RoomSounds.isValid("data:audio/ogg;base64,T2dnUw==") && RoomSounds.isValid("data:audio/wav;base64,UklGRg=="));
for (const bad of ["", null, undefined, 5, "data:text/html;base64,AAAA", "data:audio/mpeg;base64,", "data:audio/mpeg;base64,@@@", "http://exemple.test/a.mp3", "javascript:alert(1)", "data:image/png;base64,AAAA"]) assert.ok(!RoomSounds.isValid(bad), String(bad));
assert.ok(RoomSounds.isValid("data:audio/mpeg;base64," + "A".repeat(RoomSounds.MAX_LENGTH - 23)), "à la limite : accepté");
assert.ok(!RoomSounds.isValid("data:audio/mpeg;base64," + "A".repeat(RoomSounds.MAX_LENGTH)), "au-delà : refusé");

const sounds = RoomSounds.emptySounds();
assert.deepStrictEqual(RoomSounds.setSound(sounds, "join", ok), { success: true });
assert.strictEqual(sounds.join, ok);
assert.strictEqual(RoomSounds.setSound(sounds, "pirate", ok).success, false, "type inconnu");
assert.strictEqual(RoomSounds.setSound(sounds, "leave", undefined).success, false, "données absentes refusées (pas de remise à zéro par accident)");
assert.strictEqual(RoomSounds.setSound(sounds, "leave", "data:text/html;base64,AAAA").success, false);
assert.strictEqual(sounds.leave, "", "un refus ne change rien");
assert.deepStrictEqual(RoomSounds.setSound(sounds, "join", ""), { success: true });
assert.strictEqual(sounds.join, "", "« » remet le son d'origine");
assert.deepStrictEqual(RoomSounds.sanitize({ join: ok, leave: "x", notify: 3, extra: ok }), { join: ok, leave: "", notify: "" });
assert.deepStrictEqual(RoomSounds.sanitize(null), RoomSounds.emptySounds());

// Serveur : réservé au créateur, diffusé à la salle, joint à la réponse de join-room.
const server = read("server.js");
assert.match(server, /const RoomSounds = require\("\.\/public\/room-sounds\.js"\);/);
const handler = server.slice(server.indexOf('socket.on("room-sound-set"'), server.indexOf('socket.on("rename-room"'));
assert.ok(handler.includes("room.creatorId !== peerId") && handler.includes("Seul le créateur"), "créateur seulement");
assert.ok(handler.indexOf("room.creatorId !== peerId") < handler.indexOf("RoomSounds.setSound"), "contrôle du créateur AVANT toute modification");
assert.ok(handler.includes('io.to(currentRoom).emit("room-sounds"'), "diffusion à la salle");
assert.match(server, /sounds: RoomSounds\.emptySounds\(\)/, "sons dans la salle");
assert.match(server, /sounds: room\.sounds \|\| RoomSounds\.emptySounds\(\),\s*savedColor/, "sons dans la réponse de join-room");
assert.ok(!/api\/sounds/.test(server), "aucune route HTTP : rien à authentifier, rien écrit sur disque");

// Client
const client = read("public", "client.js");
assert.match(client, /playRoomSound\(kind === "join" \? "join" : "leave", presenceSoundSettings\.volume\)/, "arrivée / départ");
assert.equal((client.match(/setRoomSounds\(response\.sounds\)/g) || []).length, 2, "sons repris à chaque join (nouvelle arrivée et reprise)");
assert.match(read("public", "chat-tools.js"), /window\.playRoomSound\("notify", prefs\.soundVolume\)/, "notification de message");
const html = read("public", "index.html");
for (const id of ["room-sounds-box", "room-sounds-rows", "room-sound-file", "room-sounds-status"]) assert.ok(html.includes(`id="${id}"`), id);
assert.ok(html.indexOf('src="room-sounds.js"') > 0 && html.indexOf('src="room-sounds.js"') < html.indexOf('src="client.js"'), "room-sounds.js chargé avant client.js");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual([...new Set(ids.filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id)))], [], "aucun id en double");
assert.ok(JSON.parse(read("package.json")).scripts.test.includes("tests/v34-11.test.js"));
console.log("v34-11.test.js OK");
