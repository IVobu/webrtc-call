// V36.27 : le filtre coupe un bruit appris et laisse passer un son différent.
const assert = require("assert");
const N = require("../public/noise-learn.js");
const RATE = 48000;
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const tone = (freqs, seconds) => Float32Array.from({ length: RATE * seconds }, (_, i) => freqs.reduce((s, [f, a]) => s + a * Math.sin((2 * Math.PI * f * i) / RATE), 0) + rand() * 0.002);
const meow = tone([[650, 0.2], [1300, 0.15], [2600, 0.08]], 1);
const voice = tone([[140, 0.25], [280, 0.2], [420, 0.1]], 1);
const frames = [];
for (let i = 0; i + N.SIZE <= meow.length; i += N.HOP) frames.push(N.features(meow.subarray(i, i + N.SIZE)));
const templates = N.summarize(frames);
assert.ok(templates.length >= 1 && templates.length <= 60);
const level = (input) => {
  const gate = N.createGate(templates, 50), out = new Float32Array(128);
  let sum = 0, ref = 0;
  for (let i = 0; i + 128 <= input.length; i += 128) {
    gate(input.subarray(i, i + 128), out);
    if (i > RATE / 4) for (let k = 0; k < 128; k++) { sum += out[k] ** 2; ref += input[i + k] ** 2; }
  }
  return Math.sqrt(sum / ref);
};
assert.ok(level(meow) < 0.1, "bruit appris atténué : " + level(meow));
assert.ok(level(voice) > 0.95, "autre son intact : " + level(voice));
assert.strictEqual(N.features(new Float32Array(N.SIZE)), null, "le silence n'est pas un bruit");
console.log("v36-27 OK");
