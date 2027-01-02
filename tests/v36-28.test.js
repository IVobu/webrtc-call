// V36.28 : le bruit appris est atténué, la voix qui parle en même temps est gardée.
const assert = require("assert");
const N = require("../public/noise-learn.js");
const RATE = 48000, DELAY = N.SIZE;
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const tone = (freqs, noise = 0.002) => Float32Array.from({ length: RATE * 2 }, (_, i) => freqs.reduce((s, [f, a]) => s + a * Math.sin((2 * Math.PI * f * i) / RATE), 0) + rand() * noise);
const meow = tone([[650, 0.2], [1300, 0.15], [2600, 0.08]]);
const voice = tone([[140, 0.25], [280, 0.2], [420, 0.1]], 0);
const frames = [];
for (let i = 0; i + N.SIZE <= meow.length; i += N.HOP) frames.push(N.features(meow.subarray(i, i + N.SIZE)));
const templates = N.summarize(frames);
const run = (input) => {
  const gate = N.createGate(templates, 50), out = new Float32Array(input.length);
  for (let i = 0; i + 128 <= input.length; i += 128) gate(input.subarray(i, i + 128), out.subarray(i, i + 128));
  return out;
};
// Amplitude d'une fréquence sur la dernière seconde.
const amp = (x, f) => {
  let s = 0, c = 0;
  for (let i = RATE; i < RATE * 1.9; i++) { s += x[i] * Math.sin((2 * Math.PI * f * i) / RATE); c += x[i] * Math.cos((2 * Math.PI * f * i) / RATE); }
  return (2 * Math.hypot(s, c)) / (RATE * 0.9);
};
// Voix seule : sortie identique à l'entrée (au retard près).
const alone = run(voice);
let err = 0, ref = 0;
for (let i = RATE; i < RATE * 1.9; i++) { err += (alone[i] - voice[i - DELAY]) ** 2; ref += voice[i - DELAY] ** 2; }
assert.ok(Math.sqrt(err / ref) < 0.02, "voix seule intacte : " + Math.sqrt(err / ref));
// Le bruit arrive seul, puis la voix s'ajoute par-dessus.
const mix = meow.map((v, i) => v + (i > RATE / 2 ? voice[i] : 0));
const out = run(mix);
const kept = [140, 280, 420].map((f) => amp(out, f) / amp(mix, f));
const noiseLeft = [650, 1300, 2600].map((f) => amp(out, f) / amp(mix, f));
console.log("voix gardée", kept.map((v) => v.toFixed(2)), "bruit restant", noiseLeft.map((v) => v.toFixed(2)));
assert.ok(kept.every((v) => v > 0.85), "voix gardée pendant le bruit");
assert.ok(noiseLeft.every((v) => v < 0.35), "bruit atténué pendant la voix");
// Le bruit démarre alors que la voix parle déjà.
const late = voice.map((v, i) => v + (i > RATE / 2 ? meow[i] : 0));
const out2 = run(late);
const kept2 = [140, 280, 420].map((f) => amp(out2, f) / amp(late, f));
const left2 = [650, 1300, 2600].map((f) => amp(out2, f) / amp(late, f));
console.log("bruit tardif : voix", kept2.map((v) => v.toFixed(2)), "bruit", left2.map((v) => v.toFixed(2)));
assert.ok(kept2.every((v) => v > 0.85), "voix gardée (bruit tardif)");
assert.ok(left2.every((v) => v < 0.35), "bruit tardif atténué");
console.log("v36-28 OK");
