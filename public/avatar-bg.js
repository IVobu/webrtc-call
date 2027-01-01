(function (global) {
  "use strict";

  // Détourage local d'un fond uni (lot A4) : remplissage par diffusion depuis les
  // bords, tolérance réglable, aucun envoi réseau. Travaille sur un tableau RGBA
  // (ImageData.data) : testable sans navigateur.

  function dominantBorderColor(data, width, height) {
    const buckets = new Map();
    let total = 0;
    function sample(x, y) {
      const index = (y * width + x) * 4;
      if (data[index + 3] < 16) return;
      const key = ((data[index] >> 4) << 8) | ((data[index + 1] >> 4) << 4) | (data[index + 2] >> 4);
      const entry = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
      entry.count += 1;
      entry.r += data[index];
      entry.g += data[index + 1];
      entry.b += data[index + 2];
      buckets.set(key, entry);
      total += 1;
    }
    for (let x = 0; x < width; x += 1) {
      sample(x, 0);
      sample(x, height - 1);
    }
    for (let y = 1; y < height - 1; y += 1) {
      sample(0, y);
      sample(width - 1, y);
    }
    let best = null;
    buckets.forEach((entry) => {
      if (!best || entry.count > best.count) best = entry;
    });
    if (!best || total === 0) return null;
    return {
      r: best.r / best.count,
      g: best.g / best.count,
      b: best.b / best.count,
      share: best.count / total,
    };
  }

  // tolerance : 0 à 100. Renvoie { removed, reason }.
  function removeSolidBackground(data, width, height, tolerance) {
    const pixelCount = width * height;
    if (!data || data.length < pixelCount * 4 || width < 2 || height < 2) {
      return { removed: 0, reason: "invalid" };
    }
    const bg = dominantBorderColor(data, width, height);
    if (!bg) return { removed: 0, reason: "already-transparent" };
    if (bg.share < 0.4) return { removed: 0, reason: "no-solid-background" };

    const limit = Math.max(0, Math.min(100, Number(tolerance) || 0)) * 2.2;
    const limitSq = limit * limit;
    function distanceSq(index) {
      const dr = data[index] - bg.r;
      const dg = data[index + 1] - bg.g;
      const db = data[index + 2] - bg.b;
      return dr * dr + dg * dg + db * db;
    }

    const visited = new Uint8Array(pixelCount);
    const queue = new Int32Array(pixelCount);
    let head = 0;
    let tail = 0;
    function push(x, y) {
      const position = y * width + x;
      if (visited[position]) return;
      const index = position * 4;
      if (data[index + 3] >= 16 && distanceSq(index) > limitSq) return;
      visited[position] = 1;
      queue[tail] = position;
      tail += 1;
    }
    for (let x = 0; x < width; x += 1) {
      push(x, 0);
      push(x, height - 1);
    }
    for (let y = 1; y < height - 1; y += 1) {
      push(0, y);
      push(width - 1, y);
    }
    while (head < tail) {
      const position = queue[head];
      head += 1;
      const x = position % width;
      const y = (position - x) / width;
      if (x > 0) push(x - 1, y);
      if (x < width - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y < height - 1) push(x, y + 1);
    }

    let removed = 0;
    for (let position = 0; position < pixelCount; position += 1) {
      if (!visited[position]) continue;
      data[position * 4 + 3] = 0;
      removed += 1;
    }
    if (removed === 0) return { removed: 0, reason: "nothing-removed" };

    // Adoucit le liseré : les pixels voisins du fond retiré, proches de sa couleur,
    // deviennent partiellement transparents.
    const softLimit = limit * 1.6;
    const softSq = softLimit * softLimit;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const position = y * width + x;
        if (visited[position]) continue;
        const touches =
          (x > 0 && visited[position - 1]) ||
          (x < width - 1 && visited[position + 1]) ||
          (y > 0 && visited[position - width]) ||
          (y < height - 1 && visited[position + width]);
        if (!touches) continue;
        const index = position * 4;
        const d = distanceSq(index);
        if (d >= softSq || softSq === limitSq) continue;
        const ratio = (Math.sqrt(d) - limit) / (softLimit - limit);
        data[index + 3] = Math.round(data[index + 3] * Math.max(0, Math.min(1, ratio)));
      }
    }
    const ratio = removed / pixelCount;
    if (ratio > 0.97) {
      return { removed, reason: "too-much", ratio };
    }
    return { removed, reason: "ok", ratio };
  }

  const api = { dominantBorderColor, removeSolidBackground };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.AvatarBackground = api;
})(typeof window !== "undefined" ? window : globalThis);
