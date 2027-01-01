// L5 : images d'avatar dédiées pour les états « micro coupé » et « sourd ». Sans dépendance.
const assert = require("assert");
const fs = require("fs");
const A = require("../public/avatar-anim.js");

const full = { idle: "I", talking: "T", mutedImage: "M", deafenedImage: "D" };
const base = { idle: "I", talking: "T" };

// Priorité : sourd > muet > parle > repos
assert.strictEqual(A.pickImage(full, { deafened: true, muted: true, speaking: true }), "D");
assert.strictEqual(A.pickImage(full, { deafened: true }), "D");
assert.strictEqual(A.pickImage(full, { muted: true, speaking: true }), "M");
assert.strictEqual(A.pickImage(full, { speaking: true }), "T");
assert.strictEqual(A.pickImage(full, {}), "I");

// Sans image dédiée : comportement d'origine (un sourd peut parler)
assert.strictEqual(A.pickImage(base, { muted: true }), "I");
assert.strictEqual(A.pickImage(base, { deafened: true, speaking: true }), "T");
// Sourd sans image « sourd » mais avec image « muet » : on réutilise « muet »
assert.strictEqual(A.pickImage({ ...base, mutedImage: "M" }, { deafened: true }), "M");
// Replis et entrées invalides
assert.strictEqual(A.pickImage({ talking: "T" }, {}), "T");
assert.strictEqual(A.pickImage({ idle: "I" }, { speaking: true }), "I");
assert.strictEqual(A.pickImage(null, null), "");

// Concordance des identifiants et des champs dans les fichiers servis
const read = (f) => fs.readFileSync(`public/${f}`, "utf8");
const html = read("avatar-presets.html");
const presetsJs = read("avatar-presets.js");
for (const id of ["ap-muted-input", "ap-muted-thumb", "ap-muted-clear", "ap-deafened-input", "ap-deafened-thumb", "ap-deafened-clear", "ap-preview-state"]) {
  assert(html.includes(`id="${id}"`), `${id} absent de avatar-presets.html`);
  assert(presetsJs.includes(`"${id}"`), `${id} non utilisé dans avatar-presets.js`);
}
for (const file of ["avatar-store.js", "avatar-presets.js", "client.js"]) {
  const src = read(file);
  assert(src.includes("mutedImage") && src.includes("deafenedImage"), `${file} ne gère pas mutedImage/deafenedImage`);
}
assert(read("overlay.js").includes("pickImage") && read("overlay.js").includes("overlay-audio"), "overlay.js incomplet");
const server = fs.readFileSync("server.js", "utf8");
assert(server.includes("overlay-audio") && server.includes("mutedImage"), "server.js ne relaie pas L5");
// Le client n'appelle plus l'ancien choix d'image à la main pour les tuiles
assert(!/speaking \? profile\.talking \|\| profile\.idle/.test(read("client.js")), "ancien choix d'image restant dans client.js");

console.log("avatar-state-images : OK");
