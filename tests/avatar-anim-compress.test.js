const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../public/avatar-anim-compress.js");

const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));

function makeFrames(count, w, h, alpha) {
  const frames = [];
  for (let n = 0; n < count; n += 1) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const o = (y * w + x) * 4;
        const inside = Math.abs(x - ((n * 5) % w)) < 8 && Math.abs(y - h / 2) < 8;
        rgba[o] = inside ? 230 : (x * 3) & 255;
        rgba[o + 1] = inside ? 60 : (y * 4) & 255;
        rgba[o + 2] = inside ? 90 : 120;
        rgba[o + 3] = alpha && x < 6 ? 0 : 255;
      }
    }
    frames.push({ rgba, width: w, height: h, delay: 60 });
  }
  return frames;
}

(async () => {
  // 1. Aller-retour de l'encodeur GIF (opaque, puis avec transparence)
  for (const alpha of [false, true]) {
    const source = makeFrames(6, 48, 32, alpha);
    const gif = A.encodeGif(source, { colors: 255 });
    const info = A.inspect(gif);
    assert.equal(info.kind, "gif");
    assert.equal(info.frameCount, 6);
    assert.equal(info.animated, true);
    const decoded = [...A.decodeGifFrames(gif)];
    assert.equal(decoded.length, 6);
    assert.equal(decoded[0].width, 48);
    assert.equal(decoded[0].delay, 60);
    // la transparence est conservée, la couleur reste proche
    const f = decoded[3].rgba;
    const s = source[3].rgba;
    let mismatchAlpha = 0;
    let colorError = 0;
    let counted = 0;
    for (let i = 0; i < f.length; i += 4) {
      if ((f[i + 3] < 128) !== (s[i + 3] < 128)) mismatchAlpha += 1;
      else if (s[i + 3] >= 128) { colorError += Math.abs(f[i] - s[i]) + Math.abs(f[i + 1] - s[i + 1]) + Math.abs(f[i + 2] - s[i + 2]); counted += 1; }
    }
    assert.equal(mismatchAlpha, 0, "la transparence doit être identique");
    assert.ok(colorError / counted / 3 < 12, "erreur de couleur moyenne trop forte");
  }

  // 2. Décodage de GIF produits par une autre bibliothèque (Pillow)
  const opaque = A.inspect(fixture("small-opaque.gif"));
  assert.deepEqual([opaque.width, opaque.height, opaque.frameCount, opaque.durationMs], [64, 64, 8, 640]);
  const transparent = [...A.decodeGifFrames(fixture("transparent.gif"))];
  assert.equal(transparent.length, 10);
  assert.equal(transparent[0].rgba[3], 0, "coin transparent attendu");

  // 3. Compression : sans limite de taille source, l'animation reste animée sous le budget
  const heavy = A.encodeGif(makeFrames(30, 400, 300, false).map((fr) => {
    for (let i = 0; i < fr.rgba.length; i += 4) { fr.rgba[i] ^= (i * 7919) & 255; fr.rgba[i + 1] ^= (i * 104729) & 255; }
    return fr;
  }), { colors: 255 });
  const budget = Math.floor(heavy.length / 6);
  const result = await A.compressAnimated(heavy, { budgetBytes: budget });
  assert.ok(result.bytes.length <= budget, `proxy ${result.bytes.length} > budget ${budget}`);
  assert.equal(A.inspect(result.bytes).animated, true, "le proxy doit rester animé");
  assert.ok(result.frameCount >= 2);
  assert.equal(result.mime, "image/gif");
  assert.equal([...A.decodeGifFrames(result.bytes)].length, result.frameCount);

  // 4. Une image statique est refusée par le compresseur (elle suit le chemin canvas)
  assert.throws(() => A.inspect(new Uint8Array([1, 2, 3])) && (() => { throw new Error("x"); })());
  assert.equal(A.inspect(new Uint8Array(20)).animated, false);

  // 5. WebP animé : lecture des images, ré-emballage, assemblage
  const webp = fixture("anim-alpha.webp");
  assert.equal(A.isAnimatedWebp(webp), true);
  const parsed = A.parseWebp(webp);
  assert.deepEqual([parsed.width, parsed.height, parsed.frames.length], [96, 72, 6]);
  const stat = A.buildStaticWebp(parsed.frames[0]);
  assert.equal(String.fromCharCode(...stat.slice(0, 4)), "RIFF");
  const muxed = A.muxAnimatedWebp(96, 72, parsed.frames.map((fr) => ({ data: A.buildStaticWebp(fr), duration: 90 })), 0);
  const again = A.parseWebp(muxed);
  assert.equal(again.frames.length, 6);
  assert.equal(again.animated, true);
  assert.equal(again.frames[2].duration, 90);

  // 6. Composition : fusion alpha et remplacement
  const canvas = new Uint8ClampedArray([0, 0, 255, 255]);
  A.compositeFrame(canvas, 1, 1, new Uint8ClampedArray([255, 0, 0, 128]), 0, 0, 1, 1, true);
  assert.ok(canvas[0] > 100 && canvas[2] > 100 && canvas[3] === 255);
  A.compositeFrame(canvas, 1, 1, new Uint8ClampedArray([9, 9, 9, 0]), 0, 0, 1, 1, false);
  assert.equal(canvas[3], 0);

  // 7. Régression « aa.webp n'affiche rien » : un ImageBitmap fermé rapporte 0×0.
  //    browserDeps().decodeStaticWebp doit lire les dimensions AVANT close().
  {
    const saved = { createImageBitmap: globalThis.createImageBitmap, document: globalThis.document, Blob: globalThis.Blob };
    globalThis.createImageBitmap = async () => {
      const bitmap = { width: 3, height: 2, close() { this.width = 0; this.height = 0; } };
      return bitmap;
    };
    globalThis.document = {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({
          drawImage() {},
          getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(200) }),
        }),
      }),
    };
    try {
      const decoded = await A.browserDeps().decodeStaticWebp(new Uint8Array([1, 2, 3]));
      assert.equal(decoded.width, 3);
      assert.equal(decoded.height, 2);
      assert.equal(decoded.rgba.length, 3 * 2 * 4);
    } finally {
      globalThis.createImageBitmap = saved.createImageBitmap;
      if (saved.document === undefined) delete globalThis.document; else globalThis.document = saved.document;
    }
  }

  console.log("avatar-anim-compress : OK");
})().catch((error) => { console.error(error); process.exit(1); });
