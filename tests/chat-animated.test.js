"use strict";
// Session 8 : les GIF / WebP animés trop lourds pour le chat sont recompressés (ils restent animés)
// au lieu d'être refusés (GIF) ou figés par un redessin sur canvas (WebP).
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const client = fs.readFileSync(path.join(__dirname, "..", "public", "client.js"), "utf8");
assert.ok(/async function compressAnimatedForChat\(file\)/.test(client), "helper de compression animée du chat absent");
const prep = client.slice(client.indexOf("async function prepareChatImageFile"), client.indexOf("async function attachChatFile"));
assert.ok(/image\/gif[\s\S]*compressAnimatedForChat\(file\)/.test(prep), "le GIF lourd doit passer par la compression animée");
assert.ok(/image\/webp" && file\.size > MAX_CHAT_GIF_BYTES[\s\S]*compressAnimatedForChat\(file\)/.test(prep), "le WebP animé lourd doit passer par la compression animée");

// Le budget d'octets, une fois en base64, doit rester sous le plafond de data URL du chat (2,8 Mo).
const budgetBytes = Number((client.match(/const budgetBytes = ([\d_]+);/) || [])[1].replace(/_/g, ""));
const dataUrlLength = Math.ceil(budgetBytes / 3) * 4 + "data:image/webp;base64,".length;
assert.ok(dataUrlLength <= 2_800_000, `budget trop grand pour le chat (${dataUrlLength})`);

// Garde-fou avatar : une image entièrement transparente est refusée.
const store = fs.readFileSync(path.join(__dirname, "..", "public", "avatar-store.js"), "utf8");
assert.ok(/entièrement transparente/.test(store), "garde-fou « image vide » absent de canDisplay");
console.log("chat-animated : OK");
