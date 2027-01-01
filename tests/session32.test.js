// Session 32 : analyse d'emote, séparation casque / partages, emote par défaut locale, version téléphone.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");

const EA = require("../public/emote-avatar.js");
assert.strictEqual(EA.fromInput("<:ok:1034903209224966196>"), "https://cdn.discordapp.com/emojis/1034903209224966196.webp?size=128");
assert.ok(EA.fromInput("<a:wave:1034903209224966196>").includes(".gif"));
assert.ok(EA.fromInput("7tv:01ABCDEFGHJKMNPQRSTVWXYZ12").startsWith("https://cdn.7tv.app/emote/"));
assert.ok(EA.fromInput("twitch:emotesv2_abc").includes("static-cdn.jtvnw.net"));
assert.strictEqual(EA.fromInput("http://cdn.7tv.app/emote/x/2x.webp"), "", "http refusé");
assert.strictEqual(EA.fromInput("https://exemple.com/a.png"), "", "hôte inconnu refusé");
assert.strictEqual(EA.fromInput("n'importe quoi"), "");
assert.ok(EA.biggerVariant("https://cdn.7tv.app/emote/ID/1x.webp").endsWith("/4x.webp"));

const client = read("client.js");
assert.ok(/function silencedFor\(element\)\s*\{\s*return shareAudioEls\.has\(element\) \? sharesMuted : deafened;/.test(client));
assert.ok(client.includes("function setSharesMuted(") && client.includes("function toggleSharesMuted("));
assert.ok(client.includes("function refreshLocalDefaultAvatar("), "emote par défaut pour soi");
assert.ok(client.includes("window.CallBackground"));
assert.ok(/shareAudioEls\.add\(audio\)/.test(client), "l'audio d'un partage est enregistré");

const html = read("index.html");
["shares-btn", "rail-shares-btn", "mobile-bar", "mobile-mic-btn", "mobile-menu-btn", "mobile-hangup-btn", "call-avatar-idle-emote", "call-avatar-talking-emote"]
  .forEach((id) => assert.ok(html.includes(`id="${id}"`), id));
assert.ok(html.includes("viewport-fit=cover") && html.includes('rel="manifest"') && html.includes("mobile.js") && html.includes("emote-avatar.js"));
const presets = read("avatar-presets.html");
["talking", "idle", "muted", "deafened"].forEach((k) => assert.ok(presets.includes(`id="ap-${k}-emote"`), k));
assert.ok(presets.includes("emote-avatar.js"));
JSON.parse(read("manifest.webmanifest"));
["icon-192.png", "icon-512.png", "icon.svg", "mobile.css"].forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, "..", "public", f)), f));
console.log("Session 32 tests passed.");
