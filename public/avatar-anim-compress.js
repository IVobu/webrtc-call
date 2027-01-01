(function (global) {
  "use strict";

  // Compression d'avatars animés (lot A8) : un GIF ou un WebP animé, quelle que
  // soit sa taille, reste animé. On réduit progressivement résolution, couleurs
  // et nombre d'images jusqu'à passer sous le budget du proxy envoyé aux pairs.
  // Tout est local, sans bibliothèque ni réseau. Les parties « pixels » travaillent
  // sur des tableaux RGBA : elles sont testables sous Node (tests/avatar-anim-compress.test.js).

  const DEFAULT_BUDGET_BYTES = 1_000_000;   // proxy ≤ ~1,33 Mo en data URL (limite 1,4 M)
  const MAX_SIDE = 1000;
  const MIN_SIDE = 48;
  const FRAME_MEMORY_BUDGET = 256 * 1024 * 1024;
  const MAX_ATTEMPTS = 18;
  const MAX_FRAMES = 4000;

  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u24 = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

  // ------------------------------------------------------------------ GIF : lecture

  function isGif(bytes) {
    return bytes && bytes.length >= 13 && tag(bytes, 0).slice(0, 3) === "GIF";
  }

  // Parcourt les blocs sans décoder les pixels : compte les images, additionne les durées.
  function scanGif(bytes) {
    if (!isGif(bytes)) throw new Error("GIF illisible.");
    const width = u16(bytes, 6);
    const height = u16(bytes, 8);
    const packed = bytes[10];
    let pos = 13 + (packed & 0x80 ? 3 * (1 << ((packed & 7) + 1)) : 0);
    const frames = [];
    let gce = null;
    let loop = 0;
    function skipSubBlocks(p) {
      while (p < bytes.length && bytes[p] !== 0) p += bytes[p] + 1;
      return p + 1;
    }
    while (pos < bytes.length) {
      const block = bytes[pos];
      if (block === 0x3b) break;
      if (block === 0x21) {
        const label = bytes[pos + 1];
        if (label === 0xf9 && bytes[pos + 2] >= 4) {
          const flags = bytes[pos + 3];
          gce = {
            disposal: (flags >> 2) & 7,
            delay: u16(bytes, pos + 4),
            transparent: flags & 1 ? bytes[pos + 6] : -1,
          };
        } else if (label === 0xff && bytes[pos + 2] === 11 && tag(bytes, pos + 3) === "NETS" && bytes[pos + 15] === 3) {
          loop = u16(bytes, pos + 16);
        }
        pos = skipSubBlocks(pos + 2);
      } else if (block === 0x2c) {
        const lctFlag = bytes[pos + 9] & 0x80;
        const lctSize = lctFlag ? 3 * (1 << ((bytes[pos + 9] & 7) + 1)) : 0;
        const frame = {
          x: u16(bytes, pos + 1), y: u16(bytes, pos + 3),
          w: u16(bytes, pos + 5), h: u16(bytes, pos + 7),
          interlaced: Boolean(bytes[pos + 9] & 0x40),
          lct: lctFlag ? bytes.subarray(pos + 10, pos + 10 + lctSize) : null,
          dataStart: pos + 10 + lctSize,
          disposal: gce ? gce.disposal : 0,
          delay: gce ? gce.delay : 0,
          transparent: gce ? gce.transparent : -1,
        };
        frames.push(frame);
        gce = null;
        pos = skipSubBlocks(frame.dataStart + 1);
        if (frames.length > MAX_FRAMES) throw new Error("Animation trop longue (plus de 4000 images).");
      } else {
        break;
      }
    }
    return { width, height, loop, frames, gct: packed & 0x80 ? bytes.subarray(13, 13 + 3 * (1 << ((packed & 7) + 1))) : null, bgIndex: bytes[11] };
  }

  function lzwDecode(bytes, start, minCodeSize, pixelCount) {
    const out = new Uint8Array(pixelCount);
    const clear = 1 << minCodeSize;
    const eoi = clear + 1;
    const prefix = new Uint16Array(4096);
    const suffix = new Uint8Array(4096);
    const stack = new Uint8Array(4097);
    let size = minCodeSize + 1;
    let mask = (1 << size) - 1;
    let next = eoi + 1;
    let old = -1;
    let first = 0;
    let datum = 0;
    let bits = 0;
    let produced = 0;
    let pos = start;
    let blockEnd = start;
    let blockLen = 0;
    for (let i = 0; i < clear; i += 1) suffix[i] = i;
    while (produced < pixelCount) {
      while (bits < size) {
        if (blockLen === 0) {
          if (pos >= bytes.length) return out;
          blockLen = bytes[pos];
          pos += 1;
          if (blockLen === 0) return out;
          blockEnd = pos + blockLen;
        }
        datum |= bytes[pos] << bits;
        pos += 1;
        blockLen -= 1;
        bits += 8;
      }
      let code = datum & mask;
      datum >>>= size;
      bits -= size;
      if (code === clear) {
        size = minCodeSize + 1; mask = (1 << size) - 1; next = eoi + 1; old = -1;
        continue;
      }
      if (code === eoi) break;
      if (old === -1) {
        out[produced] = suffix[code];
        produced += 1;
        old = code;
        first = code;
        continue;
      }
      const inCode = code;
      let top = 0;
      if (code >= next) {
        stack[top] = first; top += 1;
        code = old;
      }
      while (code >= clear) {
        stack[top] = suffix[code]; top += 1;
        code = prefix[code];
        if (top > 4096) return out;
      }
      first = suffix[code];
      stack[top] = first; top += 1;
      if (next < 4096) {
        prefix[next] = old;
        suffix[next] = first;
        next += 1;
        if ((next & mask) === 0 && next < 4096) {
          size += 1;
          mask = (1 << size) - 1;
        }
      }
      old = inCode;
      while (top > 0 && produced < pixelCount) {
        top -= 1;
        out[produced] = stack[top];
        produced += 1;
      }
    }
    return out;
  }

  // Générateur synchrone d'images complètes (RGBA, canevas entier) avec gestion
  // des modes de disposition. Chaque image rendue est une copie indépendante.
  function* decodeGifFrames(bytes, info) {
    const scan = info || scanGif(bytes);
    const { width, height } = scan;
    const canvas = new Uint8ClampedArray(width * height * 4);
    let previous = null;
    for (const frame of scan.frames) {
      const palette = frame.lct || scan.gct;
      const minCode = bytes[frame.dataStart];
      if (!palette || minCode < 1 || minCode > 11) continue;
      if (frame.disposal === 3) previous = canvas.slice();
      const w = Math.min(frame.w, width - frame.x);
      const indexes = lzwDecode(bytes, frame.dataStart + 1, minCode, frame.w * frame.h);
      const rows = frame.h;
      for (let row = 0; row < rows; row += 1) {
        let target = row;
        if (frame.interlaced) {
          const pass1 = Math.ceil(rows / 8);
          const pass2 = Math.ceil((rows - 4) / 8);
          const pass3 = Math.ceil((rows - 2) / 4);
          if (row < pass1) target = row * 8;
          else if (row < pass1 + pass2) target = (row - pass1) * 8 + 4;
          else if (row < pass1 + pass2 + pass3) target = (row - pass1 - pass2) * 4 + 2;
          else target = (row - pass1 - pass2 - pass3) * 2 + 1;
        }
        const y = frame.y + target;
        if (y >= height) continue;
        for (let col = 0; col < w; col += 1) {
          const index = indexes[row * frame.w + col];
          if (index === frame.transparent) continue;
          const o = (y * width + frame.x + col) * 4;
          const p = index * 3;
          canvas[o] = palette[p]; canvas[o + 1] = palette[p + 1]; canvas[o + 2] = palette[p + 2]; canvas[o + 3] = 255;
        }
      }
      // Les navigateurs traitent 0 et 1 centième comme 10 centièmes.
      const delay = frame.delay <= 1 ? 100 : frame.delay * 10;
      yield { rgba: canvas.slice(), width, height, delay };
      if (frame.disposal === 2) {
        for (let row = 0; row < frame.h; row += 1) {
          const y = frame.y + row;
          if (y >= height) break;
          for (let col = 0; col < w; col += 1) {
            const o = (y * width + frame.x + col) * 4;
            canvas[o] = canvas[o + 1] = canvas[o + 2] = canvas[o + 3] = 0;
          }
        }
      } else if (frame.disposal === 3 && previous) {
        canvas.set(previous);
      }
    }
  }

  // ------------------------------------------------------------------ pixels

  function resizeRGBA(src, sw, sh, dw, dh) {
    if (sw === dw && sh === dh) return src;
    const out = new Uint8ClampedArray(dw * dh * 4);
    const xr = sw / dw;
    const yr = sh / dh;
    for (let dy = 0; dy < dh; dy += 1) {
      const y0 = Math.floor(dy * yr);
      const y1 = Math.min(sh, Math.max(y0 + 1, Math.ceil((dy + 1) * yr)));
      for (let dx = 0; dx < dw; dx += 1) {
        const x0 = Math.floor(dx * xr);
        const x1 = Math.min(sw, Math.max(x0 + 1, Math.ceil((dx + 1) * xr)));
        let r = 0, g = 0, b = 0, a = 0;
        for (let y = y0; y < y1; y += 1) {
          let o = (y * sw + x0) * 4;
          for (let x = x0; x < x1; x += 1, o += 4) {
            const alpha = src[o + 3];
            r += src[o] * alpha; g += src[o + 1] * alpha; b += src[o + 2] * alpha; a += alpha;
          }
        }
        const count = (y1 - y0) * (x1 - x0);
        const o = (dy * dw + dx) * 4;
        if (a > 0) {
          out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a);
          out[o + 3] = Math.round(a / count);
        }
      }
    }
    return out;
  }

  // Quantification par coupe médiane sur un histogramme 5 bits par canal.
  function buildPalette(frames, maxColors) {
    const hist = new Uint32Array(32768);
    let total = 0;
    for (const frame of frames) {
      const d = frame.rgba;
      const stride = Math.max(1, Math.floor(d.length / 4 / 400000)) * 4;
      for (let i = 0; i < d.length; i += stride) {
        if (d[i + 3] < 128) continue;
        hist[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)] += 1;
        total += 1;
      }
    }
    const bins = [];
    for (let i = 0; i < 32768; i += 1) if (hist[i]) bins.push(i);
    if (!bins.length) return [[0, 0, 0]];
    const channel = (bin, axis) => (bin >> (10 - axis * 5)) & 31;
    let boxes = [bins];
    const population = (box) => box.reduce((sum, bin) => sum + hist[bin], 0);
    while (boxes.length < maxColors) {
      let pick = -1;
      let best = 0;
      boxes.forEach((box, index) => {
        if (box.length < 2) return;
        const score = population(box);
        if (score > best) { best = score; pick = index; }
      });
      if (pick < 0) break;
      const box = boxes[pick];
      const range = [0, 1, 2].map((axis) => {
        let lo = 31, hi = 0;
        for (const bin of box) { const v = channel(bin, axis); if (v < lo) lo = v; if (v > hi) hi = v; }
        return hi - lo;
      });
      const axis = range.indexOf(Math.max(...range));
      const sorted = box.slice().sort((a, b) => channel(a, axis) - channel(b, axis));
      const half = population(sorted) / 2;
      let run = 0;
      let cut = 1;
      for (let i = 0; i < sorted.length - 1; i += 1) {
        run += hist[sorted[i]];
        cut = i + 1;
        if (run >= half) break;
      }
      boxes.splice(pick, 1, sorted.slice(0, cut), sorted.slice(cut));
    }
    return boxes.map((box) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (const bin of box) {
        const c = hist[bin];
        r += channel(bin, 0) * c; g += channel(bin, 1) * c; b += channel(bin, 2) * c; n += c;
      }
      const to8 = (v) => Math.min(255, Math.round((v / n) * 255 / 31));
      return [to8(r), to8(g), to8(b)];
    });
  }

  function makeMapper(palette, offset) {
    const lut = new Int16Array(32768).fill(-1);
    return function map(r, g, b) {
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let found = lut[key];
      if (found >= 0) return found;
      const cr = ((key >> 10) << 3) | 4, cg = (((key >> 5) & 31) << 3) | 4, cb = ((key & 31) << 3) | 4;
      let bestDist = Infinity;
      found = 0;
      for (let i = 0; i < palette.length; i += 1) {
        const dr = palette[i][0] - cr, dg = palette[i][1] - cg, db = palette[i][2] - cb;
        const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
        if (dist < bestDist) { bestDist = dist; found = i; }
      }
      lut[key] = found + offset;
      return found + offset;
    };
  }

  // ------------------------------------------------------------------ GIF : écriture

  class ByteSink {
    constructor() { this.chunks = []; this.buf = new Uint8Array(65536); this.len = 0; this.total = 0; }
    byte(v) {
      if (this.len === this.buf.length) this.flush();
      this.buf[this.len] = v; this.len += 1; this.total += 1;
    }
    u16(v) { this.byte(v & 255); this.byte((v >> 8) & 255); }
    bytes(array) { for (let i = 0; i < array.length; i += 1) this.byte(array[i]); }
    flush() { if (this.len) { this.chunks.push(this.buf.slice(0, this.len)); this.len = 0; } }
    result() {
      this.flush();
      const out = new Uint8Array(this.total);
      let offset = 0;
      for (const c of this.chunks) { out.set(c, offset); offset += c.length; }
      return out;
    }
  }

  // LZW GIF (même logique que les encodeurs de référence) ; écrit les sous-blocs.
  function lzwEncode(indexes, minCodeSize, sink) {
    const initBits = minCodeSize + 1;
    const clearCode = 1 << minCodeSize;
    const eofCode = clearCode + 1;
    const hashSize = 8209;
    const hashKeys = new Int32Array(hashSize);
    const hashVals = new Int32Array(hashSize);
    let freeEnt = clearCode + 2;
    let nBits = initBits;
    let maxCode = (1 << nBits) - 1;
    let clearFlag = false;
    let accum = 0;
    let curBits = 0;
    const block = new Uint8Array(255);
    let blockLen = 0;
    sink.byte(minCodeSize);
    function writeByte(v) {
      block[blockLen] = v; blockLen += 1;
      if (blockLen === 255) { sink.byte(255); for (let i = 0; i < 255; i += 1) sink.byte(block[i]); blockLen = 0; }
    }
    function output(code) {
      accum |= code << curBits;
      curBits += nBits;
      while (curBits >= 8) { writeByte(accum & 255); accum >>>= 8; curBits -= 8; }
      if (freeEnt > maxCode || clearFlag) {
        if (clearFlag) { nBits = initBits; maxCode = (1 << nBits) - 1; clearFlag = false; }
        else { nBits += 1; maxCode = nBits === 12 ? 4096 : (1 << nBits) - 1; }
      }
      if (code === eofCode) {
        while (curBits > 0) { writeByte(accum & 255); accum >>>= 8; curBits -= 8; }
        if (blockLen) { sink.byte(blockLen); for (let i = 0; i < blockLen; i += 1) sink.byte(block[i]); blockLen = 0; }
      }
    }
    hashKeys.fill(-1);
    output(clearCode);
    let ent = indexes[0];
    for (let n = 1; n < indexes.length; n += 1) {
      const c = indexes[n];
      const key = (c << 12) | ent;
      let h = ((c << 4) ^ ent) % hashSize;
      let hit = false;
      while (hashKeys[h] !== -1) {
        if (hashKeys[h] === key) { ent = hashVals[h]; hit = true; break; }
        h += 1; if (h === hashSize) h = 0;
      }
      if (hit) continue;
      output(ent);
      ent = c;
      if (freeEnt < 4096) {
        hashKeys[h] = key; hashVals[h] = freeEnt; freeEnt += 1;
      } else {
        hashKeys.fill(-1);
        freeEnt = clearCode + 2;
        clearFlag = true;
        output(clearCode);
      }
    }
    output(ent);
    output(eofCode);
    sink.byte(0);
  }

  // frames : [{ rgba, width, height, delay (ms) }] toutes de même taille.
  // options : { colors (≤256), loop }. Renvoie un Uint8Array GIF.
  function encodeGif(frames, options) {
    const opts = options || {};
    const { width, height } = frames[0];
    const hasAlpha = frames.some((f) => {
      for (let i = 3; i < f.rgba.length; i += 4) if (f.rgba[i] < 128) return true;
      return false;
    });
    // Sans transparence : indice 0 réservé = « inchangé » (écriture différentielle).
    const colors = Math.max(2, Math.min(255, opts.colors || 255));
    const palette = buildPalette(frames, colors);
    const offset = 1;
    const mapColor = makeMapper(palette, offset);
    const table = [[0, 0, 0]].concat(palette);
    let bitsPerPixel = 1;
    while ((1 << bitsPerPixel) < table.length) bitsPerPixel += 1;
    while (table.length < (1 << bitsPerPixel)) table.push([0, 0, 0]);

    const sink = new ByteSink();
    sink.bytes([71, 73, 70, 56, 57, 97]);
    sink.u16(width); sink.u16(height);
    sink.byte(0x80 | ((bitsPerPixel - 1) << 4) | (bitsPerPixel - 1));
    sink.byte(0); sink.byte(0);
    for (const c of table) { sink.byte(c[0]); sink.byte(c[1]); sink.byte(c[2]); }
    sink.bytes([0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1]);
    sink.u16(opts.loop === undefined ? 0 : opts.loop); sink.byte(0);

    let previousIdx = null;
    for (let f = 0; f < frames.length; f += 1) {
      const d = frames[f].rgba;
      const idx = new Uint8Array(width * height);
      for (let i = 0, p = 0; i < idx.length; i += 1, p += 4) {
        idx[i] = d[p + 3] < 128 ? 0 : mapColor(d[p], d[p + 1], d[p + 2]);
      }
      let x0 = 0, y0 = 0, x1 = width, y1 = height;
      let disposal = hasAlpha ? 2 : 1;
      let out = idx;
      if (!hasAlpha && previousIdx) {
        // différentiel : les pixels identiques à l'image précédente deviennent « transparents »
        let minX = width, minY = height, maxX = -1, maxY = -1;
        out = new Uint8Array(idx.length);
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const i = y * width + x;
            if (idx[i] !== previousIdx[i]) {
              out[i] = idx[i];
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < 0) { minX = 0; minY = 0; maxX = 0; maxY = 0; }
        x0 = minX; y0 = minY; x1 = maxX + 1; y1 = maxY + 1;
      } else if (hasAlpha) {
        let minX = width, minY = height, maxX = -1, maxY = -1;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            if (idx[y * width + x] !== 0) {
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < 0) { minX = 0; minY = 0; maxX = 0; maxY = 0; }
        x0 = minX; y0 = minY; x1 = maxX + 1; y1 = maxY + 1;
      }
      const w = x1 - x0;
      const h = y1 - y0;
      const crop = new Uint8Array(w * h);
      for (let y = 0; y < h; y += 1) {
        crop.set(out.subarray((y0 + y) * width + x0, (y0 + y) * width + x0 + w), y * w);
      }
      const delayCs = Math.max(2, Math.round((frames[f].delay || 100) / 10));
      sink.bytes([0x21, 0xf9, 4, (disposal << 2) | 1]);
      sink.u16(delayCs); sink.byte(0); sink.byte(0);
      sink.byte(0x2c); sink.u16(x0); sink.u16(y0); sink.u16(w); sink.u16(h); sink.byte(0);
      lzwEncode(crop, Math.max(2, bitsPerPixel), sink);
      previousIdx = idx;
    }
    sink.byte(0x3b);
    return sink.result();
  }

  // ------------------------------------------------------------------ WebP animé

  function parseWebp(bytes) {
    if (!bytes || bytes.length < 20 || tag(bytes, 0) !== "RIFF" || tag(bytes, 8) !== "WEBP") {
      throw new Error("WebP illisible.");
    }
    const info = { width: 0, height: 0, animated: false, loop: 0, frames: [], hasAlpha: false };
    let pos = 12;
    const end = Math.min(bytes.length, 8 + u32(bytes, 4));
    while (pos + 8 <= end) {
      const type = tag(bytes, pos);
      const size = u32(bytes, pos + 4);
      const body = pos + 8;
      if (body + size > bytes.length) break;
      if (type === "VP8X") {
        info.animated = Boolean(bytes[body] & 0x02);
        info.hasAlpha = Boolean(bytes[body] & 0x10);
        info.width = u24(bytes, body + 4) + 1;
        info.height = u24(bytes, body + 7) + 1;
      } else if (type === "ANIM") {
        info.loop = u16(bytes, body + 4);
      } else if (type === "ANMF") {
        const flags = bytes[body + 15];
        info.frames.push({
          x: u24(bytes, body) * 2, y: u24(bytes, body + 3) * 2,
          w: u24(bytes, body + 6) + 1, h: u24(bytes, body + 9) + 1,
          duration: u24(bytes, body + 12),
          blend: !(flags & 2),
          dispose: Boolean(flags & 1),
          data: bytes.subarray(body + 16, body + size),
        });
        if (info.frames.length > MAX_FRAMES) throw new Error("Animation trop longue (plus de 4000 images).");
      }
      pos = body + size + (size & 1);
    }
    return info;
  }

  function isAnimatedWebp(bytes) {
    try {
      const info = parseWebp(bytes);
      return info.animated && info.frames.length > 1;
    } catch { return false; }
  }

  function riffChunk(type, payload) {
    const pad = payload.length & 1;
    const out = new Uint8Array(8 + payload.length + pad);
    for (let i = 0; i < 4; i += 1) out[i] = type.charCodeAt(i);
    out[4] = payload.length & 255; out[5] = (payload.length >> 8) & 255;
    out[6] = (payload.length >> 16) & 255; out[7] = (payload.length >>> 24) & 255;
    out.set(payload, 8);
    return out;
  }

  function concat(parts) {
    let total = 0;
    parts.forEach((p) => { total += p.length; });
    const out = new Uint8Array(total);
    let offset = 0;
    parts.forEach((p) => { out.set(p, offset); offset += p.length; });
    return out;
  }

  function put24(array, offset, value) {
    array[offset] = value & 255; array[offset + 1] = (value >> 8) & 255; array[offset + 2] = (value >> 16) & 255;
  }

  // Extrait ALPH / VP8 / VP8L d'un WebP statique (avec ou sans VP8X).
  function staticWebpImageChunks(bytes) {
    const parts = [];
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const type = tag(bytes, pos);
      const size = u32(bytes, pos + 4);
      const total = 8 + size + (size & 1);
      if (type === "ALPH" || type === "VP8 " || type === "VP8L") parts.push(bytes.subarray(pos, pos + total));
      pos += total;
    }
    if (!parts.length) throw new Error("Image WebP sans données.");
    return concat(parts);
  }

  // images : [{ data (WebP statique), duration (ms) }], toutes de la taille width×height.
  function muxAnimatedWebp(width, height, images, loop) {
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x02 | 0x10;
    put24(vp8x, 4, width - 1); put24(vp8x, 7, height - 1);
    const anim = new Uint8Array(6);
    anim[4] = (loop || 0) & 255; anim[5] = ((loop || 0) >> 8) & 255;
    const parts = [riffChunk("VP8X", vp8x), riffChunk("ANIM", anim)];
    images.forEach((image) => {
      const payload = staticWebpImageChunks(image.data);
      const head = new Uint8Array(16);
      put24(head, 6, width - 1); put24(head, 9, height - 1);
      put24(head, 12, Math.max(1, Math.min(0xffffff, Math.round(image.duration || 100))));
      head[15] = 0x02; // pas de fusion, pas d'effacement : image entière
      parts.push(riffChunk("ANMF", concat([head, payload])));
    });
    const body = concat(parts);
    const riff = new Uint8Array(12 + body.length);
    riff.set([82, 73, 70, 70], 0);
    const size = 4 + body.length;
    riff[4] = size & 255; riff[5] = (size >> 8) & 255; riff[6] = (size >> 16) & 255; riff[7] = (size >>> 24) & 255;
    riff.set([87, 69, 66, 80], 8);
    riff.set(body, 12);
    return riff;
  }

  // Enveloppe une image de l'animation en WebP statique décodable par le navigateur.
  function buildStaticWebp(frame) {
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x10;
    put24(vp8x, 4, frame.w - 1); put24(vp8x, 7, frame.h - 1);
    const body = concat([riffChunk("VP8X", vp8x), frame.data]);
    const out = new Uint8Array(12 + body.length);
    out.set([82, 73, 70, 70], 0);
    const size = 4 + body.length;
    out[4] = size & 255; out[5] = (size >> 8) & 255; out[6] = (size >> 16) & 255; out[7] = (size >>> 24) & 255;
    out.set([87, 69, 66, 80], 8);
    out.set(body, 12);
    return out;
  }

  // Compose une image (fusion alpha « source-over » ou remplacement) dans le canevas.
  function compositeFrame(canvas, canvasWidth, canvasHeight, rgba, fx, fy, fw, fh, blend) {
    for (let y = 0; y < fh; y += 1) {
      const cy = fy + y;
      if (cy >= canvasHeight) break;
      for (let x = 0; x < fw; x += 1) {
        const cx = fx + x;
        if (cx >= canvasWidth) break;
        const s = (y * fw + x) * 4;
        const d = (cy * canvasWidth + cx) * 4;
        const sa = rgba[s + 3];
        if (!blend || sa === 255 || canvas[d + 3] === 0) {
          canvas[d] = rgba[s]; canvas[d + 1] = rgba[s + 1]; canvas[d + 2] = rgba[s + 2]; canvas[d + 3] = sa;
        } else if (sa > 0) {
          const da = canvas[d + 3];
          const outA = sa + (da * (255 - sa)) / 255;
          canvas[d] = Math.round((rgba[s] * sa + (canvas[d] * da * (255 - sa)) / 255) / outA);
          canvas[d + 1] = Math.round((rgba[s + 1] * sa + (canvas[d + 1] * da * (255 - sa)) / 255) / outA);
          canvas[d + 2] = Math.round((rgba[s + 2] * sa + (canvas[d + 2] * da * (255 - sa)) / 255) / outA);
          canvas[d + 3] = Math.round(outA);
        }
      }
    }
  }

  // deps.decodeStaticWebp(bytes) → Promise<{ rgba, width, height }>
  async function decodeWebpFrames(info, deps, onFrame) {
    const canvas = new Uint8ClampedArray(info.width * info.height * 4);
    let pendingClear = null;
    for (const frame of info.frames) {
      if (pendingClear) {
        const p = pendingClear;
        for (let y = 0; y < p.h; y += 1) {
          for (let x = 0; x < p.w; x += 1) {
            const cx = p.x + x, cy = p.y + y;
            if (cx >= info.width || cy >= info.height) continue;
            const o = (cy * info.width + cx) * 4;
            canvas[o] = canvas[o + 1] = canvas[o + 2] = canvas[o + 3] = 0;
          }
        }
        pendingClear = null;
      }
      const decoded = await deps.decodeStaticWebp(buildStaticWebp(frame));
      compositeFrame(canvas, info.width, info.height, decoded.rgba, frame.x, frame.y, decoded.width, decoded.height, frame.blend);
      await onFrame({ rgba: canvas.slice(), width: info.width, height: info.height, delay: Math.max(20, frame.duration || 100) });
      if (frame.dispose) pendingClear = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
    }
  }

  // ------------------------------------------------------------------ orchestration

  function sniff(bytes) {
    if (isGif(bytes)) return "gif";
    if (bytes && bytes.length > 12 && tag(bytes, 0) === "RIFF" && tag(bytes, 8) === "WEBP") return "webp";
    return "";
  }

  // Renvoie { kind, width, height, frameCount, durationMs, animated } sans décoder les pixels.
  function inspect(bytes) {
    const kind = sniff(bytes);
    if (kind === "gif") {
      const scan = scanGif(bytes);
      const durationMs = scan.frames.reduce((s, f) => s + (f.delay <= 1 ? 100 : f.delay * 10), 0);
      return { kind, width: scan.width, height: scan.height, frameCount: scan.frames.length, durationMs, animated: scan.frames.length > 1 };
    }
    if (kind === "webp") {
      const info = parseWebp(bytes);
      const durationMs = info.frames.reduce((s, f) => s + Math.max(20, f.duration || 100), 0);
      return { kind, width: info.width, height: info.height, frameCount: info.frames.length, durationMs, animated: info.animated && info.frames.length > 1 };
    }
    return { kind: "", width: 0, height: 0, frameCount: 0, durationMs: 0, animated: false };
  }

  // Fusionne les durées quand on ne garde qu'une image sur `step`.
  function decimate(frames, step) {
    if (step <= 1) return frames;
    const out = [];
    for (let i = 0; i < frames.length; i += step) {
      let delay = 0;
      for (let j = i; j < Math.min(frames.length, i + step); j += 1) delay += frames[j].delay;
      out.push({ rgba: frames[i].rgba, width: frames[i].width, height: frames[i].height, delay });
    }
    return out;
  }

  function scaleFrames(frames, factor) {
    const dw = Math.max(2, Math.round(frames[0].width * factor));
    const dh = Math.max(2, Math.round(frames[0].height * factor));
    if (dw === frames[0].width && dh === frames[0].height) return frames;
    return frames.map((f) => ({ rgba: resizeRGBA(f.rgba, f.width, f.height, dw, dh), width: dw, height: dh, delay: f.delay }));
  }

  // bytes : fichier source complet (GIF ou WebP animé), taille libre.
  // options : { budgetBytes, deps: { decodeStaticWebp, encodeStaticWebp }, onProgress }
  // Renvoie { bytes, mime, width, height, frameCount, attempts, scale, step }.
  async function compressAnimated(bytes, options) {
    const opts = options || {};
    const budget = opts.budgetBytes || DEFAULT_BUDGET_BYTES;
    const deps = opts.deps || {};
    const progress = typeof opts.onProgress === "function" ? opts.onProgress : () => {};
    const info = inspect(bytes);
    if (!info.animated) throw new Error("Cette image n'est pas animée.");
    if (info.width < 1 || info.height < 1) throw new Error("Dimensions d'image illisibles.");

    const startFactor = Math.min(1, MAX_SIDE / Math.max(info.width, info.height));
    const memoryFactor = Math.sqrt(FRAME_MEMORY_BUDGET / (info.frameCount * info.width * info.height * 4));
    const factor0 = Math.min(startFactor, memoryFactor);
    const dw = Math.max(2, Math.round(info.width * factor0));
    const dh = Math.max(2, Math.round(info.height * factor0));

    const frames = [];
    const push = (frame) => {
      frames.push({
        rgba: resizeRGBA(frame.rgba, frame.width, frame.height, dw, dh),
        width: dw, height: dh, delay: frame.delay,
      });
      progress({ stage: "decode", done: frames.length, total: info.frameCount });
    };
    if (info.kind === "gif") {
      for (const frame of decodeGifFrames(bytes)) push(frame);
    } else {
      if (typeof deps.decodeStaticWebp !== "function") throw new Error("Décodage WebP indisponible dans ce navigateur.");
      await decodeWebpFrames(parseWebp(bytes), deps, push);
    }
    if (frames.length < 2) throw new Error("Animation illisible.");

    // GIF en sortie pour un GIF ; WebP animé pour un WebP si l'encodeur du navigateur sait écrire du WebP.
    const wantWebp = info.kind === "webp" && typeof deps.encodeStaticWebp === "function";
    let scale = 1;
    let step = 1;
    let quality = 0.82;
    let colors = 255;
    let attempts = 0;
    let best = null;

    async function build() {
      let set = decimate(frames, step);
      set = scaleFrames(set, scale);
      if (wantWebp) {
        const images = [];
        for (const frame of set) {
          images.push({ data: await deps.encodeStaticWebp(frame.rgba, frame.width, frame.height, quality), duration: frame.delay });
        }
        return { bytes: muxAnimatedWebp(set[0].width, set[0].height, images, 0), mime: "image/webp", width: set[0].width, height: set[0].height, frameCount: set.length };
      }
      return { bytes: encodeGif(set, { colors }), mime: "image/gif", width: set[0].width, height: set[0].height, frameCount: set.length };
    }

    while (attempts < MAX_ATTEMPTS) {
      attempts += 1;
      progress({ stage: "encode", attempt: attempts, scale, step });
      const candidate = await build();
      if (!best || candidate.bytes.length < best.bytes.length) best = candidate;
      if (candidate.bytes.length <= budget) { best = candidate; break; }
      const ratio = budget / candidate.bytes.length;
      const avgDelay = info.durationMs / info.frameCount * step;
      const minSideNow = Math.min(candidate.width, candidate.height);
      if (wantWebp && quality > 0.5) quality = Math.max(0.4, quality - 0.2);
      else if (!wantWebp && colors > 64 && ratio > 0.55) colors = Math.max(64, Math.floor(colors / 2));
      else if (avgDelay < 45 && frames.length / step > 12) step += 1;
      else if (minSideNow > MIN_SIDE) scale *= Math.max(0.45, Math.min(0.9, Math.sqrt(ratio) * 0.93));
      else if (frames.length / step > 4) step += 1;
      else break;
    }
    if (!best || best.bytes.length > budget) {
      throw new Error("Impossible de rendre cette animation assez légère, même très réduite.");
    }
    return { ...best, attempts, scale, step, sourceFrames: info.frameCount };
  }

  // ------------------------------------------------------------------ navigateur

  function browserDeps() {
    const doc = global.document;
    async function decodeStaticWebp(webpBytes) {
      const bitmap = await global.createImageBitmap(new global.Blob([webpBytes], { type: "image/webp" }));
      // Lire les dimensions AVANT close() : une fois fermé, le bitmap rapporte 0×0
      // (toutes les images étaient alors composées avec une largeur nulle = avatar vide).
      const width = bitmap.width;
      const height = bitmap.height;
      const canvas = doc.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(0, 0, width, height);
      if (typeof bitmap.close === "function") bitmap.close();
      return { rgba: data.data, width, height };
    }
    async function encodeStaticWebp(rgba, width, height, quality) {
      const canvas = doc.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      context.putImageData(new global.ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (!blob || blob.type !== "image/webp") throw new Error("Encodage WebP indisponible.");
      return new Uint8Array(await blob.arrayBuffer());
    }
    return { decodeStaticWebp, encodeStaticWebp };
  }

  // Le navigateur sait-il écrire du WebP ? (Safari renvoie du PNG.)
  async function canEncodeWebp() {
    try {
      const deps = browserDeps();
      const out = await deps.encodeStaticWebp(new Uint8ClampedArray(16), 2, 2, 0.8);
      return out.length > 12 && tag(out, 8) === "WEBP";
    } catch { return false; }
  }

  function bytesToDataUrl(bytes, mime) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return `data:${mime};base64,${global.btoa(binary)}`;
  }

  global.AvatarAnimCompress = {
    DEFAULT_BUDGET_BYTES,
    sniff,
    inspect,
    scanGif,
    decodeGifFrames,
    encodeGif,
    parseWebp,
    isAnimatedWebp,
    muxAnimatedWebp,
    buildStaticWebp,
    compositeFrame,
    decodeWebpFrames,
    resizeRGBA,
    compressAnimated,
    browserDeps,
    canEncodeWebp,
    bytesToDataUrl,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = global.AvatarAnimCompress;
})(typeof window !== "undefined" ? window : globalThis);
