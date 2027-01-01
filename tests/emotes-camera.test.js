// V34.6 : emotes nettes et réglables, ID Twitch longs, caméra activée par défaut, suppressions d'avatars respectées.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const client = read("public", "client.js");

// 1. upscaleEmoteUrl (extrait du code réel).
const start = client.indexOf("function upscaleEmoteUrl");
const end = client.indexOf("function chatEmoteUrl");
assert.ok(start > 0 && end > start, "upscaleEmoteUrl présent");
const upscale = new Function(client.slice(start, end) + "; return upscaleEmoteUrl;")();
const discord = new URL(upscale("https://cdn.discordapp.com/emojis/123456789012345678.webp?size=48&quality=lossless"));
assert.equal(discord.searchParams.get("size"), "128");
assert.equal(discord.searchParams.get("quality"), "lossless");
assert.equal(new URL(upscale("https://cdn.discordapp.com/emojis/123456789012345678.gif?size=96")).searchParams.get("size"), "128");
assert.equal(upscale("https://cdn.7tv.app/emote/01ABCDEFGH/1x.webp"), "https://cdn.7tv.app/emote/01ABCDEFGH/4x.webp");
assert.equal(upscale("https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_abc/default/dark/1.0"), "https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_abc/default/dark/3.0");
assert.equal(upscale("https://cdn.betterttv.net/emote/5f1b0186cf6d2144653d2970/2x.webp"), "https://cdn.betterttv.net/emote/5f1b0186cf6d2144653d2970/3x.webp");
assert.equal(upscale("https://cdn.frankerfacez.com/emote/28138/1"), "https://cdn.frankerfacez.com/emote/28138/4");
assert.equal(upscale("https://media.tenor.com/abc/x.gif"), "https://media.tenor.com/abc/x.gif", "autres hébergeurs inchangés");
assert.match(client, /image\.src = upscaleEmoteUrl\(url\);/);
assert.match(client, /return ok \? upscaleEmoteUrl\(url\.href\) : "";/);

// 2. ID Twitch « emotesv2_ » + 32 caractères = 41 : doit être accepté (limite 64).
const idPattern = /^(7tv|twitch|discord|bttv):\s*([0-9A-Za-z_-]{1,64})$/i;
assert.ok(idPattern.test("twitch:emotesv2_" + "a".repeat(32)));
assert.ok(client.includes(idPattern.source), "regex client");
assert.ok(read("public", "emote-avatar.js").includes(idPattern.source), "regex import avatar");
assert.ok(!/\{1,40\}\)\$\/i/.test(client + read("public", "emote-avatar.js")), "ancienne limite 40 retirée");

// 3. Taille des emotes réglable (24 à 96 px, 40 par défaut).
assert.match(client, /emoteSize: 40,/);
assert.match(client, /Math\.max\(24, Math\.min\(96, Number\(prefs\.emoteSize\) \|\| 40\)\)/);
assert.match(read("public", "index.html"), /id="chat-pref-emote-size" min="24" max="96"/);
assert.match(read("public", "chat-tools.js"), /--chat-emote-size/);
assert.match(read("public", "style.css"), /height: var\(--chat-emote-size, 40px\)/);

// 4. Caméra des autres : fonction coupée par défaut, activée automatiquement quand une caméra arrive.
const camStart = client.indexOf("function loadCameraFeaturePreference");
const camBody = client.slice(camStart, camStart + 700);
assert.match(camBody, /let enabled = false;/, "coupée par défaut (V34.7)");
assert.match(client, /function cameraAutoEnableAllowed\(\)/);
assert.match(client, /if \(enabled && !cameraFeatureEnabled && cameraAutoEnableAllowed\(\)\) \{\s+setCameraFeatureEnabled\(true, false\);/, "s'active toute seule quand une caméra arrive, sans mémoriser");
assert.match(client, /getItem\(CAMERA_FEATURE_STORAGE_KEY\) !== "false"/, "choix explicite « coupée » respecté");

// 5. La sauvegarde du profil ne ressuscite pas les avatars supprimés.
assert.ok(!/mergeForPush\(payload, existing\)/.test(read("public", "profile-sync.js")));

console.log("emotes-camera.test.js OK");
