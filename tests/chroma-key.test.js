// V35.0 : retrait d'un fond vert côté spectateur (fonctions pures, sans canvas).
const assert = require("assert");
const Chroma = require("../public/chroma-key.js");

assert.equal(Chroma.DEFAULTS.key, "#00b140");
assert.deepStrictEqual(Chroma.hexToRgb("#00b140"), [0, 177, 64]);
assert.deepStrictEqual(Chroma.hexToRgb("n'importe quoi"), [0, 177, 64]);
assert.deepStrictEqual(Chroma.normalizeOptions({ threshold: 500, smoothness: -20, key: "#ABCDEF" }), { threshold: 100, smoothness: 0, key: "#abcdef" });

const options = { threshold: 42, smoothness: 18, key: "#00b140" };
assert.equal(Chroma.pixelAlpha(0, 177, 64, options), 0, "le vert de la clé disparaît");
assert.equal(Chroma.pixelAlpha(0, 178, 65, options), 0, "une nuance proche du vert disparaît");
assert.equal(Chroma.pixelAlpha(220, 30, 30, options), 255, "un rouge est conservé");
assert.equal(Chroma.pixelAlpha(245, 245, 245, options), 255, "un blanc est conservé");
assert.equal(Chroma.pixelAlpha(15, 90, 25, { threshold: 0, smoothness: 0, key: "#00b140" }), 255, "avec un seuil nul, un vert sombre est conservé");
assert.equal(Chroma.pixelAlpha(0, 177, 64, { threshold: 0, smoothness: 0, key: "#00b140" }), 0);

const image = { data: new Uint8ClampedArray([
  0, 177, 64, 255,
  200, 20, 20, 255,
  0, 177, 64, 128,
]) };
const removed = Chroma.applyToImageData(image, options);
assert.equal(removed, 2);
assert.equal(image.data[3], 0);
assert.equal(image.data[7], 255);
assert.equal(image.data[11], 0);
assert.equal(Chroma.applyToImageData(null, options), 0);

const high = Chroma.normalizeOptions({ threshold: 100, smoothness: 0 });
const low = Chroma.normalizeOptions({ threshold: 0, smoothness: 0 });
assert.ok(Chroma.pixelAlpha(100, 180, 110, high) <= Chroma.pixelAlpha(100, 180, 110, low), "un seuil élevé retire plus de pixels");
assert.ok(Chroma.createRenderer && typeof Chroma.createRenderer === "function");

console.log("chroma-key.test.js OK");
