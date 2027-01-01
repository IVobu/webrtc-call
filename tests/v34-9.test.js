// V34.9 : réglages rangés, pseudo dans Participants, chat qui revient à sa place, PiP rapide, son des partages dans les actions de salle.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const html = read("public", "index.html");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual([...new Set(ids.filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id)))], [], "aucun id en double");
const sectionOf = (name) => { const s = html.indexOf(`data-settings-section="${name}"`); const e = html.indexOf("</details>", s); return html.slice(s, e); };

const display = sectionOf("display");
// V34.10 : « Affichage » a été resserré (voir tests/v34-10.test.js) ; les outils (raccourcis, PiP, import OBS) ont leurs propres panneaux.
for (const heading of ["Pseudos et contours", "Ce qui est affiché", "Animations et performances"]) assert.ok(display.includes(heading), heading);
for (const id of ["show-pseudonyms", "show-speaking-outline", "show-share-borders", "show-own-share", "show-avatar-strip", "show-shares", "local-anim-speech-off", "local-anim-idle-off", "eco-mode"]) {
  assert.ok(display.includes(`id="${id}"`), id + " dans Affichage");
}
for (const id of ["open-shortcuts-menu", "open-pip-quick"]) assert.ok(html.includes(`id="${id}"`), id + " présent dans la page");
assert.ok(!display.includes("chat-pref-"), "les réglages du chat ne sont plus dans Affichage");
const chat = sectionOf("chat-look");
for (const id of ["chat-pref-side", "chat-pref-right", "chat-pref-gif-size", "chat-pref-name-size", "chat-pref-emote-size", "chat-pref-avatar-size"]) assert.ok(chat.includes(`id="${id}"`), id + " dans Chat");
assert.ok(!html.slice(html.indexOf('id="room-settings-section"'), html.indexOf('id="participants-section"')).includes("show-avatar-strip"), "cases d'affichage sorties de Salle");
assert.ok(html.indexOf('id="call-name-input"') > html.indexOf('id="participants-section"') && html.indexOf('id="call-name-input"') < html.indexOf('id="participants-list"'), "pseudo dans Participants");
assert.match(html, /id="open-pip-quick-room"/);

const tools = read("public", "chat-tools.js");
assert.match(tools, /const anchor = \$\("participants-section"\);/);
assert.match(tools, /anchor\.after\(chatSectionEl\)/);
assert.ok(!/querySelector\("\.rail-section:last-of-type"\)/.test(tools), "plus de retour du chat tout en bas");
assert.match(read("public", "share-tools.js"), /open-pip-quick-room/);
assert.match(read("public", "style.css"), /@media \(min-width: 901px\) \{ #shares-btn \{ display: none; \} \}/);
assert.match(html, /id="rail-shares-btn"[^>]*data-proxy="shares-btn"/, "le bouton du rail pilote l'original caché");
assert.ok(fs.existsSync(path.join(__dirname, "..", "docs", "backlog-v35.md")));
console.log("v34-9.test.js OK");
