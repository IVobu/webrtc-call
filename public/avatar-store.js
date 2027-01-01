(function (global) {
  "use strict";

  const DB_NAME = "webrtc-call-avatar-store-v1";
  const DB_VERSION = 1;
  const PRESET_STORE = "presets";
  const AVATAR_DIR = "avatars";
  const MAX_SIDE = 2000;
  const MAX_PROXY_DATA_URL = 3_500_000;
  const MAX_SOURCE_PIXELS = 100_000_000;
  const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

  let databasePromise = null;

  function isStorageSupported() {
    try {
      return Boolean(global.indexedDB);
    } catch {
      return false;
    }
  }

  function isOpfsSupported() {
    try {
      return Boolean(global.navigator && global.navigator.storage && global.navigator.storage.getDirectory);
    } catch {
      return false;
    }
  }

  function makeId() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return `avatar-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function detectImageType(bytes) {
    if (!bytes || !bytes.length) return "";
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    ) return "image/png";
    if (
      bytes.length >= 6 &&
      bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
    ) return "image/gif";
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "image/jpeg";
    }
    if (
      bytes.length >= 12 &&
      String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
      String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
    ) return "image/webp";
    return "";
  }

  function parseImageDimensions(bytes, type) {
    if (!bytes || !bytes.length) return { width: 0, height: 0 };
    if (type === "image/png" && bytes.length >= 24) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    if (type === "image/gif" && bytes.length >= 10) {
      return {
        width: bytes[6] | (bytes[7] << 8),
        height: bytes[8] | (bytes[9] << 8),
      };
    }
    if (type === "image/jpeg") {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = bytes[offset + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
        if (marker >= 0xc0 && marker <= 0xc3) {
          return {
            height: (bytes[offset + 5] << 8) | bytes[offset + 6],
            width: (bytes[offset + 7] << 8) | bytes[offset + 8],
          };
        }
        if (length < 2) break;
        offset += 2 + length;
      }
    }
    if (type === "image/webp" && bytes.length >= 30) {
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === "VP8X") {
        return {
          width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
          height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
        };
      }
      if (chunk === "VP8 " && bytes.length >= 30) {
        return {
          width: (bytes[26] | (bytes[27] << 8)) & 0x3fff,
          height: (bytes[28] | (bytes[29] << 8)) & 0x3fff,
        };
      }
      if (chunk === "VP8L" && bytes.length >= 25) {
        const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >>> 14) & 0x3fff) + 1,
        };
      }
    }
    return { width: 0, height: 0 };
  }

  async function readHeader(file, length = 64 * 1024) {
    const source = typeof file.slice === "function" ? file.slice(0, length) : file;
    const buffer = await source.arrayBuffer();
    return new Uint8Array(buffer);
  }

  async function validateFile(file) {
    if (!file || !ALLOWED_TYPES.has(file.type)) {
      throw new Error("Choisis un PNG, JPEG, GIF ou WebP. Les SVG et autres formats ne sont pas acceptés.");
    }
    const header = await readHeader(file);
    const detected = detectImageType(header);
    if (!detected || detected !== file.type) {
      throw new Error("Le contenu du fichier ne correspond pas à son type image.");
    }
    const dimensions = parseImageDimensions(header, detected);
    if (
      dimensions.width > 0 &&
      dimensions.height > 0 &&
      dimensions.width * dimensions.height > MAX_SOURCE_PIXELS
    ) {
      throw new Error("Cette image dépasse la limite de sécurité de 100 mégapixels.");
    }
    return { type: detected, width: dimensions.width, height: dimensions.height };
  }

  function readAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new global.FileReader();
      reader.addEventListener("load", () => resolve(String(reader.result || "")));
      reader.addEventListener("error", () => reject(reader.error || new Error("Lecture du fichier impossible.")));
      reader.readAsDataURL(blob);
    });
  }

  async function decodeImage(file) {
    if (typeof global.createImageBitmap === "function") {
      const bitmap = await global.createImageBitmap(file);
      return {
        image: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup() { if (typeof bitmap.close === "function") bitmap.close(); },
      };
    }
    const url = global.URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new global.Image();
        element.addEventListener("load", () => resolve(element));
        element.addEventListener("error", () => reject(new Error("Image illisible.")));
        element.src = url;
      });
      return {
        image,
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
        cleanup() { global.URL.revokeObjectURL(url); },
      };
    } catch (error) {
      global.URL.revokeObjectURL(url);
      throw error;
    }
  }

  function drawProxy(image, width, height, scale) {
    const canvas = global.document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Compression d'image indisponible.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // GIF / WebP animés : l'animation est toujours conservée, quelle que soit la
  // taille du fichier source. Sous le budget et ≤ 2000 px : envoyé tel quel.
  // Sinon : recompression locale (résolution, couleurs, images) jusqu'au budget.
  async function generateAnimatedProxy(file, info, onProgress) {
    const codec = global.AvatarAnimCompress;
    if (!codec) return null;
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      throw new Error("Ce fichier est trop gros pour être lu en mémoire par le navigateur. Réduis-le d'abord (par exemple avec un outil de conversion).");
    }
    let details;
    try {
      details = codec.inspect(bytes);
    } catch {
      return null;
    }
    if (!details.animated) return null;
    const budget = Math.floor(MAX_PROXY_DATA_URL * 0.75) - 64;
    if (bytes.length <= budget && details.width <= MAX_SIDE && details.height <= MAX_SIDE) {
      return {
        dataUrl: codec.bytesToDataUrl(bytes, info.type),
        width: details.width,
        height: details.height,
        resized: false,
        preservedAnimation: true,
        animated: true,
        compressed: false,
      };
    }
    const deps = details.kind === "webp" ? codec.browserDeps() : {};
    if (details.kind === "webp" && !(await codec.canEncodeWebp())) delete deps.encodeStaticWebp;
    const result = await codec.compressAnimated(bytes, { budgetBytes: budget, deps, onProgress });
    return {
      dataUrl: codec.bytesToDataUrl(result.bytes, result.mime),
      width: result.width,
      height: result.height,
      resized: result.width < details.width || result.height < details.height,
      preservedAnimation: true,
      animated: true,
      compressed: true,
      originalBytes: bytes.length,
      proxyBytes: result.bytes.length,
      frames: result.frameCount,
      sourceFrames: result.sourceFrames,
    };
  }

  async function generateProxyInner(file, onProgress) {
    const info = await validateFile(file);
    const budgetBytes = Math.floor(MAX_PROXY_DATA_URL * 0.75) - 64;
    if (
      info.type === "image/gif" &&
      file.size <= budgetBytes &&
      info.width <= MAX_SIDE &&
      info.height <= MAX_SIDE
    ) {
      // GIF léger : gardé tel quel (pixels et transparence intacts).
      const dataUrl = await readAsDataUrl(file);
      if (dataUrl.length <= MAX_PROXY_DATA_URL) {
        return {
          dataUrl,
          width: info.width,
          height: info.height,
          resized: false,
          preservedAnimation: true,
          animated: true,
          compressed: false,
        };
      }
    }
    if (info.type === "image/gif" || info.type === "image/webp") {
      const animated = await generateAnimatedProxy(file, info, onProgress);
      if (animated) return animated;
    }

    // Image fixe qui rentre dans les limites : le fichier d'origine est gardé octet pour octet.
    if (file.size <= budgetBytes && info.width <= MAX_SIDE && info.height <= MAX_SIDE) {
      const dataUrl = await readAsDataUrl(file);
      if (dataUrl.length <= MAX_PROXY_DATA_URL) {
        return { dataUrl, width: info.width, height: info.height, resized: false, preservedAnimation: false, animated: false };
      }
    }
    return generateStaticProxy(file);
  }

  // Image statique (ou première image d'une animation illisible) : redessinée sur un canvas.
  async function generateStaticProxy(file) {
    const decoded = await decodeImage(file);
    try {
      if (!decoded.width || !decoded.height) throw new Error("Dimensions d'image illisibles.");
      let scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height));
      let canvas = drawProxy(decoded.image, decoded.width, decoded.height, scale);
      let quality = 1; // sans perte tant que ça rentre
      let dataUrl = canvas.toDataURL("image/webp", quality);
      while (dataUrl.length > MAX_PROXY_DATA_URL && quality > 0.84) {
        quality -= 0.05;
        dataUrl = canvas.toDataURL("image/webp", quality);
      }
      while (dataUrl.length > MAX_PROXY_DATA_URL && Math.max(canvas.width, canvas.height) > 320) {
        scale *= 0.8;
        canvas = drawProxy(decoded.image, decoded.width, decoded.height, scale);
        dataUrl = canvas.toDataURL("image/webp", 0.92);
      }
      if (dataUrl.length > MAX_PROXY_DATA_URL) {
        throw new Error("L'image reste trop lourde après compression.");
      }
      return {
        dataUrl,
        width: canvas.width,
        height: canvas.height,
        resized: scale < 1 || canvas.width < decoded.width || canvas.height < decoded.height,
        preservedAnimation: false,
        animated: false,
      };
    } finally {
      decoded.cleanup();
    }
  }

  // Vérifie que le navigateur sait vraiment afficher le proxy (WebP animé recomposé
  // illisible = avatar vide sans message). Hors navigateur ou sans réponse : on suppose que oui.
  function canDisplay(dataUrl) {
    if (typeof global.Image !== "function" || typeof global.document === "undefined") return Promise.resolve(true);
    return new Promise((resolve) => {
      const probe = new global.Image();
      const timer = setTimeout(() => resolve(true), 4000);
      probe.onload = () => {
        clearTimeout(timer);
        if (!(probe.naturalWidth > 0 && probe.naturalHeight > 0)) { resolve(false); return; }
        // Une image « valide » mais entièrement transparente = avatar vide : on la refuse aussi.
        try {
          const size = 32;
          const canvas = global.document.createElement("canvas");
          canvas.width = size; canvas.height = size;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          context.drawImage(probe, 0, 0, size, size);
          const data = context.getImageData(0, 0, size, size).data;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 8) { resolve(true); return; }
          resolve(false);
        } catch { resolve(true); }
      };
      probe.onerror = () => { clearTimeout(timer); resolve(false); };
      probe.src = dataUrl;
    });
  }

  async function generateProxy(file, onProgress) {
    let result = null;
    let firstError = null;
    try {
      result = await generateProxyInner(file, onProgress);
    } catch (error) {
      firstError = error;
    }
    if (result && (await canDisplay(result.dataUrl))) return result;
    // Repli : première image redessinée (l'animation est perdue mais l'avatar s'affiche).
    try {
      const fallback = await generateStaticProxy(file);
      if (await canDisplay(fallback.dataUrl)) {
        return { ...fallback, animationLost: Boolean(result) };
      }
    } catch (fallbackError) {
      if (!firstError) firstError = fallbackError;
    }
    if (firstError) throw firstError;
    throw new Error("Image illisible par ce navigateur : essaie de la réexporter en PNG ou en GIF.");
  }

  function openDatabase() {
    if (!isStorageSupported()) return Promise.reject(new Error("IndexedDB indisponible."));
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = global.indexedDB.open(DB_NAME, DB_VERSION);
      request.addEventListener("upgradeneeded", () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(PRESET_STORE)) {
          database.createObjectStore(PRESET_STORE, { keyPath: "id" });
        }
      });
      request.addEventListener("success", () => resolve(request.result));
      request.addEventListener("error", () => reject(request.error || new Error("Ouverture du stockage impossible.")));
    });
    return databasePromise;
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.addEventListener("success", () => resolve(request.result));
      request.addEventListener("error", () => reject(request.error || new Error("Opération de stockage impossible.")));
    });
  }

  function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
      transaction.addEventListener("complete", () => resolve());
      transaction.addEventListener("abort", () => reject(transaction.error || new Error("Transaction interrompue.")));
      transaction.addEventListener("error", () => reject(transaction.error || new Error("Transaction en erreur.")));
    });
  }

  async function listPresets() {
    const database = await openDatabase();
    const transaction = database.transaction(PRESET_STORE, "readonly");
    const records = await requestResult(transaction.objectStore(PRESET_STORE).getAll());
    await transactionDone(transaction);
    return records.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  async function savePreset(preset) {
    const database = await openDatabase();
    const record = {
      id: preset.id,
      name: String(preset.name || "Avatar").slice(0, 80),
      idle: preset.idle || "",
      talking: preset.talking || "",
      mutedImage: preset.mutedImage || "",
      deafenedImage: preset.deafenedImage || "",
      anim: preset.anim || null,
      shortcut: typeof preset.shortcut === "string" ? preset.shortcut.slice(0, 40) : "",
      originals: preset.originals || {},
      createdAt: preset.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    const transaction = database.transaction(PRESET_STORE, "readwrite");
    transaction.objectStore(PRESET_STORE).put(record);
    await transactionDone(transaction);
    return record;
  }

  async function getPreset(id) {
    const database = await openDatabase();
    const transaction = database.transaction(PRESET_STORE, "readonly");
    const record = await requestResult(transaction.objectStore(PRESET_STORE).get(id));
    await transactionDone(transaction);
    return record || null;
  }

  async function removeOriginal(name) {
    if (!name || !isOpfsSupported()) return;
    try {
      const root = await global.navigator.storage.getDirectory();
      const directory = await root.getDirectoryHandle(AVATAR_DIR, { create: false });
      await directory.removeEntry(name);
    } catch (error) {
      if (error && error.name !== "NotFoundError") {
        console.error("Impossible de supprimer l'avatar d'origine:", error);
      }
    }
  }

  async function deletePreset(id) {
    const preset = await getPreset(id);
    if (preset && preset.originals) {
      await Promise.all(Object.values(preset.originals).map((original) => removeOriginal(original && original.name)));
    }
    const database = await openDatabase();
    const transaction = database.transaction(PRESET_STORE, "readwrite");
    transaction.objectStore(PRESET_STORE).delete(id);
    await transactionDone(transaction);
  }

  async function ensureQuota(bytes) {
    const storage = global.navigator && global.navigator.storage;
    if (!storage) return null;
    if (typeof storage.persist === "function") {
      try { await storage.persist(); } catch {}
    }
    if (typeof storage.estimate !== "function") return null;
    const estimate = await storage.estimate();
    if (estimate && estimate.quota > 0 && estimate.usage + bytes > estimate.quota * 0.95) {
      throw new Error("Espace de stockage insuffisant pour conserver l'image d'origine.");
    }
    return estimate;
  }

  async function writeOriginal(presetId, slot, file, type) {
    if (!isOpfsSupported()) return null;
    const root = await global.navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle(AVATAR_DIR, { create: true });
    const extension = type === "image/jpeg" ? "jpg" : type.split("/")[1] || "img";
    const safeId = String(presetId).replace(/[^a-zA-Z0-9_-]/g, "_");
    const name = `${safeId}-${slot}-${Date.now()}.${extension}`;
    const handle = await directory.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await file.stream().pipeTo(writable);
    return { name, size: file.size, type };
  }

  const isBlankPreset = (preset) => !preset || (!preset.idle && !preset.talking && !preset.mutedImage && !preset.deafenedImage);

  // Ancien format d'avatar (clé « webrtc-call-avatar-v1 » : idle / talking, ou liste « presets »). Importé s'il n'y a encore AUCUN vrai avatar :
  // un preset VIDE créé automatiquement au premier démarrage (« Avatar 1 ») ne bloque plus la reprise de l'ancien avatar.
  async function migrateLegacy(stored) {
    if (!stored || typeof stored !== "object") return [];
    const image = (value) => (typeof value === "string" && /^data:image\//i.test(value) ? value : "");
    const items = [];
    const take = (item, fallbackName) => {
      if (!item || typeof item !== "object") return;
      const candidate = {
        id: typeof item.id === "string" && item.id && item.id.length <= 200 ? item.id : makeId(),
        name: typeof item.name === "string" && item.name ? item.name : fallbackName,
        idle: image(item.idle),
        talking: image(item.talking),
        mutedImage: image(item.mutedImage),
        deafenedImage: image(item.deafenedImage),
        anim: item.anim && typeof item.anim === "object" ? item.anim : null,
        shortcut: typeof item.shortcut === "string" ? item.shortcut : "",
      };
      if (!isBlankPreset(candidate)) items.push(candidate);
    };
    if (Array.isArray(stored.presets)) stored.presets.slice(0, 200).forEach((item, index) => take(item, `Avatar importé ${index + 1}`));
    if (!items.length) take(stored, "Avatar importé");
    if (!items.length) return [];
    const existing = await listPresets();
    if (existing.some((preset) => !isBlankPreset(preset))) return existing;
    for (const blank of existing) await deletePreset(blank.id);
    const saved = [];
    for (const item of items) saved.push(await savePreset(item));
    return saved;
  }

  global.AvatarStore = {
    MAX_SIDE,
    MAX_PROXY_DATA_URL,
    MAX_SOURCE_PIXELS,
    detectImageType,
    parseImageDimensions,
    validateFile,
    generateProxy,
    isStorageSupported,
    isOpfsSupported,
    ensureQuota,
    listPresets,
    getPreset,
    savePreset,
    deletePreset,
    writeOriginal,
    removeOriginal,
    migrateLegacy,
    makeId,
  };
})(typeof window !== "undefined" ? window : globalThis);
