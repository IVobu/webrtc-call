// Fenêtre des presets (session 9) : limite de 100, styles d'animation, vues bibliothèque/édition.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const anim = require("../public/avatar-anim.js");

const pub = (name) => fs.readFileSync(path.join(__dirname, "..", "public", name), "utf8");

for (const style of ["bounce", "pulse", "sway", "wiggle", "shake", "random", "none"]) {
  assert.ok(anim.STYLES.includes(style), `style ${style} manquant`);
  assert.strictEqual(anim.normalize({ style }).style, style);
}
assert.strictEqual(anim.normalize({ style: "inconnu" }).style, "bounce");

for (const css of ["style.css", "overlay.css", "avatar-anim.css"]) {
  const text = pub(css);
  assert.match(text, /\.avatar-anim-wiggle/, `${css} : wiggle`);
  assert.match(text, /\.avatar-anim-shake/, `${css} : shake`);
  assert.match(text, /@keyframes avatar-wiggle/, `${css} : keyframes wiggle`);
  assert.match(text, /@keyframes avatar-shake/, `${css} : keyframes shake`);
}
for (const html of ["index.html", "avatar-presets.html"]) {
  const text = pub(html);
  assert.match(text, /value="wiggle"/, `${html} : option wiggle`);
  assert.match(text, /value="shake"/, `${html} : option shake`);
  assert.match(text, /value="none"/, `${html} : option none`);
}

const page = pub("avatar-presets.html");
assert.match(page, /id="ap-library-view"/);
assert.match(page, /id="ap-editor-view"/);
assert.match(page, /Paramètre Reactive image/);
assert.match(pub("avatar-presets.js"), /const MAX_PRESETS = 100;/);
assert.match(pub("client.js"), /const MAX_AVATAR_PRESETS = 100;/);
assert.match(pub("client.js"), /type === "select-preset"/);

console.log("avatar-presets-window : OK");
