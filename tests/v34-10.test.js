// V34.10 : « Affichage » rangé, avatar glissé vers OBS (taille d'origine), groupe OBS sur une ligne, chat à droite qui défile.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const html = read("public", "index.html");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual([...new Set(ids.filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id)))], [], "aucun id en double");
const sectionOf = (name) => { const s = html.indexOf(`data-settings-section="${name}"`); assert.ok(s >= 0, "panneau " + name); return html.slice(s, html.indexOf("</details>", s)); };

// ---- 1. Réglages rangés : chaque case injectée par share-tools.js va dans son panneau ----
const display = sectionOf("display");
for (const heading of ["Pseudos et contours", "Ce qui est affiché", "Boutons sur les partages", "Animations et performances"]) assert.ok(display.includes(heading), heading);
for (const slot of ["slot-display-visible", "slot-display-tools"]) assert.ok(display.includes(`id="${slot}"`), slot + " dans Affichage");
for (const id of ["open-pip-quick", "open-shortcuts-menu"]) assert.ok(!display.includes(`id="${id}"`), id + " n'est plus dans Affichage");
assert.ok(sectionOf("chat-look").includes('id="slot-chat-display"'), "chat : emplacement des cases déplacées");
assert.ok(sectionOf("pip").includes('id="slot-pip"') && sectionOf("pip").includes('id="open-pip-quick"'), "panneau PiP");
assert.ok(sectionOf("share-quality").includes('id="slot-share-audio"'), "volume du partage dans Qualité de mon partage");
const tools = sectionOf("tools");
for (const id of ["open-shortcuts-menu", "obs-layout"]) assert.ok(tools.includes(`id="${id}"`), id + " dans Raccourcis et OBS");
const share = read("public", "share-tools.js");
for (const [call, slot] of [["label", "slot-chat-display"], ["chatBtnLabel", "slot-chat-display"], ["pipLabel", "slot-pip"], ["aboveLabel", "slot-display-tools"], ["levelLabel", "slot-share-audio"], ["railChatLabel", "slot-chat-display"], ["avatarsLabel", "slot-display-visible"], ["box", "slot-pip"]]) {
  assert.ok(share.includes(`place(${call}, "${slot}")`), `${call} -> ${slot}`);
}
assert.ok(!/\.after\((chatBtnLabel|pipLabel|aboveLabel|levelLabel|railChatLabel|avatarsLabel|box)\)/.test(share), "plus d'insertion en chaîne dans Affichage");

// ---- 2. Avatar glissé vers OBS ----
const drop = require("../public/obs-drop.js");
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const fakeTransfer = () => { const store = {}; return { types: [], effectAllowed: "", setData(t, v) { store[t] = v; this.types.push(t); }, getData: (t) => store[t] || "", files: [] }; };
const dt = fakeTransfer();
assert.ok(drop.writePayload(dt, { name: "Test", idle: png, talking: "" }) && drop.hasPayload(dt));
assert.deepStrictEqual(drop.readPayload(dt), { name: "Test", idle: png, talking: png }, "repos recopié si pas d'image « parle »");
assert.strictEqual(drop.writePayload(fakeTransfer(), { name: "x", idle: "http://exemple.test/a.png" }), false, "seules les images data: valides sont acceptées");
const bad = fakeTransfer(); bad.setData(drop.PAYLOAD_TYPE, JSON.stringify({ idle: "javascript:alert(1)" })); assert.strictEqual(drop.readPayload(bad), null);
const big = "data:image/png;base64," + "A".repeat(3600000);
const fakeDeps = (limitFactor) => ({
  loadImage: async () => ({ naturalWidth: 1000, naturalHeight: 800 }),
  createCanvas: (width, height) => ({ width, height, getContext: () => ({ drawImage() {} }), toDataURL: (type) => `data:${type};base64,${"A".repeat(Math.round(width * height * limitFactor))}` }),
});
(async () => {
  const same = await drop.fit(png);
  assert.deepStrictEqual(same, { data: png, resized: false, flattened: false }, "petite image : taille d'origine conservée");
  const shrunk = await drop.fit(big, fakeDeps(0.5));
  assert.ok(shrunk.resized && shrunk.data.length <= drop.MAX_LENGTH && shrunk.data.length > 1000, "grosse image : réduite juste assez");
  assert.ok(shrunk.data.length > 100000, "premier palier (85 %) retenu : pas de réduction excessive");
  assert.strictEqual((await drop.fit("data:image/gif;base64," + "A".repeat(3600000), fakeDeps(0.5))).flattened, true, "GIF réduit = figé, signalé");
  await assert.rejects(() => drop.fit(big, fakeDeps(200)), /trop lourde/);
  await assert.rejects(() => drop.fit("data:text/html;base64,AAAA"), /non acceptée/);
  const collected = await drop.collect(dt);
  assert.deepStrictEqual([collected.idle, collected.talking, collected.resized], [png, png, false]);
  const calls = [];
  await drop.send("http://localhost:3000", "a".repeat(24), { idle: png, talking: png }, async (url, opts) => { calls.push([url, opts.method, JSON.parse(opts.body)]); return { json: async () => ({ success: true }) }; });
  assert.deepStrictEqual(calls[0].slice(0, 2), ["http://localhost:3000/api/obs-avatar/" + "a".repeat(24), "POST"]);
  await assert.rejects(() => drop.send("", "k", {}, async () => ({ json: async () => ({ success: false, error: "Refusé." }) })), /Refusé/);
  assert.match(drop.describe({ name: "Test", resized: false }), /Taille d'origine conservée/);
  console.log("v34-10.test.js OK");
})().catch((error) => { console.error(error); process.exit(1); });

const client = read("public", "client.js");
assert.match(client, /card\.draggable = true;[\s\S]{0,200}ObsAvatarDrop\.writePayload/, "carte d'avatar déplaçable avec ses images");
assert.match(client, /bindZone\(zone, \{[\s\S]{0,200}overlayBaseOrigin\(\)/, "zone de dépose liée au serveur local");
assert.match(read("public", "avatar-presets.js"), /effectAllowed = "move"; if \(window\.ObsAvatarDrop\) window\.ObsAvatarDrop\.writePayload/, "la copie d'images est ajoutée APRÈS effectAllowed");
for (const file of ["index.html", "avatar-presets.html", "overlay.html"]) assert.ok(read("public", file).includes('src="obs-drop.js"'), file + " charge obs-drop.js");
const importPage = read("public", "obs-import.html");
assert.ok(importPage.includes("ObsAvatarDrop.fit") && !importPage.includes("640 /"), "import : plus de réduction forcée à 640 px");
assert.match(read("server.js"), /"Access-Control-Allow-Private-Network": "true"/, "envoi depuis un site distant vers le serveur local");

// ---- 3. Groupe OBS sur une ligne ----
const overlay = read("public", "overlay.js");
assert.ok(overlay.includes('overlayParams.get("layout") !== "wrap"') && overlay.includes('"overlay-row"') && overlay.includes('"overlay-single"'));
const css = read("public", "overlay.css");
assert.match(css, /body\.overlay-row \.overlay-peers\s*\{[^}]*flex-wrap:\s*nowrap/);
assert.match(css, /body\.overlay-single \.overlay-avatar\s*\{[^}]*flex:\s*1 1 0/);
assert.match(client, /layout", "wrap"/, "le lien de groupe porte layout=wrap si choisi");
assert.match(client, /OBS_LAYOUT_STORAGE_KEY = "webrtc-call-obs-layout-v1"/);

// ---- 4. Chat à droite ----
const style = read("public", "style.css");
assert.match(style, /\.chat-dock \.rail-chat::details-content\s*\{[^}]*min-height:\s*0/, "conteneur ::details-content borné");
assert.match(style, /\.chat-dock \.rail-chat > \.chat-panel\s*\{[^}]*max-height:\s*100%/);

// ---- 5. Version cohérente ----
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
assert.match(pkg.version, /^\d+\.\d+\.0$/);
assert.strictEqual(lock.version, pkg.version);
assert.strictEqual(lock.packages[""].version, pkg.version);
assert.strictEqual(lock.packages["node_modules/unpipe"].version, "1.0.0", "unpipe : version alignée sur son archive");
assert.ok(pkg.scripts.test.includes("tests/v34-10.test.js"), "v34-10 dans npm test");
