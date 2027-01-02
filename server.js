const vision = require("./public/jdr-vision.js");
const { randomInt } = require("crypto");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const zlib = require("zlib");
const { execFileSync } = require("child_process");
const { createTransferManager } = require("./transfer.js");
const { createColorsStore, hueToHex } = require("./colors-store.js");
const { createCloudflareTurn, loadConfig: loadCloudflareTurnConfig, sanitizeIceServers, shouldForceRelay } = require("./cloudflare-turn.js");
const packageInfo = require("./package.json");
const AvatarAnim = require("./public/avatar-anim.js");
const RoomSounds = require("./public/room-sounds.js");

const PORT = process.env.PORT || 3000;
const MAX_CHAT_MESSAGE_LENGTH = 500;
const MAX_CHAT_HISTORY = 100;
const CHAT_RATE_LIMIT_MS = 250;
const MAX_CHAT_IMAGE_DATA_URL = 1_500_000;
const MAX_CHAT_GIF_DATA_URL = 2_800_000;
const MAX_CHAT_FILE_DATA_URL = 2_800_000;
const MAX_ROOM_IMAGE_BYTES = 20 * 1024 * 1024;
const OVERLAY_AVATAR_PATTERN = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_OVERLAY_AVATAR_LENGTH = 3_500_000;
const ROOM_CODE_PATTERN = /^[a-z0-9]{3,10}$/i;
const CHAT_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;

const CHAT_FILE_PATTERN = /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/i;

// T13 : pièce jointe quelconque (jusqu'à ~2 Mo). Le client la propose en téléchargement, jamais en affichage.
function cleanChatFile(file) {
  if (!file || typeof file !== "object") return null;
  const name = typeof file.name === "string"
    ? file.name.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, "_").trim().slice(0, 120)
    : "";
  const data = file.data;
  if (!name || typeof data !== "string" || data.length > MAX_CHAT_FILE_DATA_URL || !CHAT_FILE_PATTERN.test(data)) return null;
  return { name, data };
}

function chatImageBytes(image) {
  if (typeof image !== "string") return 0;
  const base64 = image.slice(image.indexOf(",") + 1);
  return Math.ceil((base64.length * 3) / 4);
}

function isValidChatImage(image) {
  if (typeof image !== "string" || !CHAT_IMAGE_PATTERN.test(image)) return false;
  // GIF et WebP : animations possibles, donc même plafond.
  const limit = image.startsWith("data:image/gif;") || image.startsWith("data:image/webp;")
    ? MAX_CHAT_GIF_DATA_URL
    : MAX_CHAT_IMAGE_DATA_URL;
  return image.length <= limit;
}

function pruneChatHistory(room) {
  let imageBytes = room.messages.reduce(
    (total, message) => total + chatImageBytes(message.image) + chatImageBytes(message.file && message.file.data),
    0
  );
  while (
    room.messages.length > MAX_CHAT_HISTORY ||
    imageBytes > MAX_ROOM_IMAGE_BYTES
  ) {
    const [removed] = room.messages.splice(0, 1);
    imageBytes -= chatImageBytes(removed && removed.image) + chatImageBytes(removed && removed.file && removed.file.data);
  }
}

function readGit(args, fallback = "") {
  try {
    return execFileSync("git", args, {
      cwd: __dirname,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 3000,
      windowsHide: true,
    }).trim();
  } catch {
    return fallback;
  }
}

const buildInfo = {
  app: packageInfo.name,
  version: packageInfo.version,
  label: "V" + String(packageInfo.version).split(".").slice(0, 2).join("."), // « V34.0 » : voir CHANGELOG.md
  directory: __dirname,
  branch: readGit(["rev-parse", "--abbrev-ref", "HEAD"], "inconnue"),
  commit: readGit(["rev-parse", "--short", "HEAD"], "inconnu"),
  commitDate: readGit(["log", "-1", "--format=%cI"]),
  dirty: readGit(["status", "--porcelain"]) !== "",
  startedAt: new Date().toISOString(),
  serverMtimeMs: fs.statSync(__filename).mtimeMs,
  features: ["screen-share-free-tiles", "text-chat", "chat-images", "room-reconnect", "overlay-obs", "avatar-anim", "whisper", "room-kick-lock", "avatar-folders"],
  pid: process.pid,
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  maxHttpBufferSize: 16 * 1024 * 1024,
  // Session 25 : 10 s + 10 s coupait à tort les invités derrière le tunnel Cloudflare (pic de latence, onglet en
  // arrière-plan) : l'hôte, lui, reste en local et ne voyait jamais la coupure. 20 s + 30 s : une vraie panne est
  // encore détectée en moins d'une minute, mais un simple à-coup réseau ne fait plus partir le participant.
  pingInterval: 20000,
  pingTimeout: 30000,
});

// Diagnostic des déconnexions (session 25) : les dernières coupures avec leur cause, visibles sur /api/diag
// et dans la console du serveur. « ping timeout » / « transport close » = réseau de l'invité (tunnel, Wi-Fi, veille).
const disconnectLog = [];
function logDisconnect(entry) {
  disconnectLog.push(Object.assign({ at: new Date().toISOString() }, entry));
  if (disconnectLog.length > 100) disconnectLog.shift();
}
app.get("/api/diag", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    uptimeSeconds: Math.round(process.uptime()),
    pingInterval: 20000,
    pingTimeout: 30000,
    rooms: [...rooms.entries()].map(([code, room]) => ({ code, peers: room.peers.size })),
    reconnectGraceMs: RECONNECT_GRACE_MS,
    transfers: transfers.stats(),
    recentDisconnects: disconnectLog.slice(-50),
  });
});

// Chargement rapide SANS risque d'ancienne version : les fichiers texte (html, js, css) sont
// compressés (brotli / gzip, mis en cache en mémoire jusqu'à modification du fichier) et envoyés avec
// un ETag + « Cache-Control: no-cache ». Le navigateur revalide à chaque ouverture : si rien n'a changé
// le serveur répond 304 (quelques octets au lieu de ~550 Ko dans le tunnel), sinon il reçoit la nouvelle version.
const PUBLIC_DIR = path.join(__dirname, "public");
const COMPRESSIBLE = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};
const SOCKET_CLIENT_FILE = path.join(__dirname, "node_modules", "socket.io", "client-dist", "socket.io.min.js");
const compressedCache = new Map(); // "fichier|mtime|encodage" -> Buffer

function pickEncoding(req) {
  const accepted = String(req.headers["accept-encoding"] || "");
  if (/\bbr\b/.test(accepted)) return "br";
  if (/\bgzip\b/.test(accepted)) return "gzip";
  return "identity";
}

function compressedBody(file, mtimeMs, encoding) {
  const key = `${file}|${mtimeMs}|${encoding}`;
  let body = compressedCache.get(key);
  if (!body) {
    const raw = fs.readFileSync(file);
    if (encoding === "br") {
      body = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    } else if (encoding === "gzip") {
      body = zlib.gzipSync(raw, { level: 6 });
    } else {
      body = raw;
    }
    for (const oldKey of compressedCache.keys()) {
      if (oldKey.startsWith(`${file}|`) && oldKey.endsWith(`|${encoding}`)) compressedCache.delete(oldKey);
    }
    compressedCache.set(key, body);
  }
  return body;
}

function sendTextFile(req, res, file, contentType) {
  let stat;
  try { stat = fs.statSync(file); } catch (error) { return false; }
  if (!stat.isFile()) return false;
  const encoding = pickEncoding(req);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${encoding}"`;
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("ETag", etag);
  res.setHeader("Vary", "Accept-Encoding");
  res.setHeader("Content-Type", contentType);
  if (req.headers["if-none-match"] === etag) {
    res.statusCode = 304;
    res.end();
    return true;
  }
  const body = compressedBody(file, Math.floor(stat.mtimeMs), encoding);
  if (encoding !== "identity") res.setHeader("Content-Encoding", encoding);
  res.setHeader("Content-Length", body.length);
  if (req.method === "HEAD") res.end();
  else res.end(body);
  return true;
}

app.get("/vendor/socket.io.min.js", (req, res, next) => {
  if (!sendTextFile(req, res, SOCKET_CLIENT_FILE, COMPRESSIBLE[".js"])) next();
});

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let pathname;
  try { pathname = decodeURIComponent(req.path); } catch (error) { return next(); }
  if (pathname.endsWith("/")) pathname += "index.html";
  const contentType = COMPRESSIBLE[path.extname(pathname).toLowerCase()];
  if (!contentType) return next();
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return next();
  if (!sendTextFile(req, res, file, contentType)) next();
});

// Autres fichiers (sons, images) : revalidation par ETag, jamais de version périmée.
app.use(
  express.static(PUBLIC_DIR, {
    etag: true,
    lastModified: true,
    setHeaders(res) {
      res.setHeader("Cache-Control", "no-cache");
    },
  })
);

// Session 30 : recherche de GIF GIPHY. La clé reste sur le serveur (variable GIPHY_API_KEY ou fichier giphy.json,
// ignoré par git) : les navigateurs ne la voient jamais. Réponses simplifiées, mises en cache 60 s, limitées par IP.
const https = require("https");
function loadGiphyKey() {
  if (process.env.GIPHY_API_KEY) return String(process.env.GIPHY_API_KEY).trim();
  try {
    const file = JSON.parse(fs.readFileSync(path.join(__dirname, "giphy.json"), "utf8"));
    return file && typeof file.apiKey === "string" ? file.apiKey.trim() : "";
  } catch (error) { return ""; }
}
const GIPHY_HOST_PATTERN = /^https:\/\/(?:media\d*|i)\.giphy\.com\/[A-Za-z0-9_\/.\-]+$/;
const giphyCache = new Map();
const giphyHits = new Map();
function giphyRequest(pathAndQuery) {
  return new Promise((resolve, reject) => {
    const req = https.get({ host: "api.giphy.com", path: pathAndQuery, timeout: 6000, headers: { Accept: "application/json" } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; if (body.length > 2_000_000) req.destroy(new Error("réponse trop grande")); });
      res.on("end", () => {
        if (res.statusCode !== 200) return reject(new Error(`GIPHY ${res.statusCode}`));
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    });
    req.on("timeout", () => req.destroy(new Error("délai dépassé")));
    req.on("error", reject);
  });
}
app.get("/api/gifs/status", (req, res) => {
  res.set("Cache-Control", "no-store").json({ enabled: Boolean(loadGiphyKey()) });
});
app.get("/api/gifs/:kind(search|trending)", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const key = loadGiphyKey();
  if (!key) return res.status(503).json({ success: false, error: "Recherche de GIF non configurée (GIPHY_API_KEY ou giphy.json)." });
  const now = Date.now();
  const hits = (giphyHits.get(req.ip) || []).filter((t) => now - t < 60_000);
  if (hits.length >= 150) return res.status(429).json({ success: false, error: "Trop de recherches, attends un instant." });
  hits.push(now);
  giphyHits.set(req.ip, hits);
  const query = String(req.query.q || "").trim().slice(0, 60);
  const offset = Math.max(0, Math.min(400, parseInt(req.query.offset, 10) || 0));
  if (req.params.kind === "search" && !query) return res.json({ success: true, gifs: [] });
  const params = new URLSearchParams({ api_key: key, limit: "24", offset: String(offset), rating: "pg-13", lang: "fr" });
  if (req.params.kind === "search") params.set("q", query);
  const apiPath = `/v1/gifs/${req.params.kind}?${params}`;
  const cacheKey = `${req.params.kind}|${query}|${offset}`;
  const cached = giphyCache.get(cacheKey);
  if (cached && now - cached.at < 60_000) return res.json({ success: true, gifs: cached.gifs });
  try {
    const data = await giphyRequest(apiPath);
    const gifs = (Array.isArray(data.data) ? data.data : []).map((item) => {
      const images = item && item.images ? item.images : {};
      const preview = (images.fixed_height_small || images.fixed_height || {}).url;
      const previewLarge = (images.fixed_height || images.fixed_height_small || {}).url;
      const full = (images.fixed_height || images.original || {}).url;
      const clean = (url) => (typeof url === "string" ? url.split("?")[0] : "");
      return { id: String(item.id || ""), title: String(item.title || "").slice(0, 80), preview: clean(preview), previewLarge: clean(previewLarge), url: clean(full) };
    }).filter((gif) => gif.id && GIPHY_HOST_PATTERN.test(gif.preview) && GIPHY_HOST_PATTERN.test(gif.previewLarge) && GIPHY_HOST_PATTERN.test(gif.url));
    if (giphyCache.size > 200) giphyCache.clear();
    giphyCache.set(cacheKey, { at: now, gifs });
    res.json({ success: true, gifs });
  } catch (error) {
    console.error("[gifs] GIPHY :", error.message);
    res.status(502).json({ success: false, error: "GIPHY ne répond pas." });
  }
});

// Session 30 : avatar importé pour OBS (page /obs-import.html ou dépôt d'une image sur la source OBS). Un fichier léger par
// clé OBS dans data/obs-avatars/ ; la source OBS l'utilise à la place de l'avatar de l'appel (l'état de parole reste celui de l'appel).
const OBS_AVATAR_DIR = path.join(__dirname, "data", "obs-avatars");
const resolveObsId = require("./obs-names")(path.join(__dirname, "data", "obs-names.json"));
const obsAvatarCache = new Map();
const obsWithoutNames = new Set(); // clés OBS dont la personne a masqué les pseudos
function readObsAvatar(obsId) {
  if (!OBS_ID_PATTERN.test(String(obsId || ""))) return null;
  if (obsAvatarCache.has(obsId)) return obsAvatarCache.get(obsId);
  let value = null;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(OBS_AVATAR_DIR, `${obsId}.json`), "utf8"));
    const ok = (v) => typeof v === "string" && v.length <= MAX_OVERLAY_AVATAR_LENGTH && OVERLAY_AVATAR_PATTERN.test(v);
    value = { idle: ok(raw.idle) ? raw.idle : "", talking: ok(raw.talking) ? raw.talking : "" };
    if (!value.idle && !value.talking) value = null;
  } catch (error) { value = null; }
  obsAvatarCache.set(obsId, value);
  return value;
}
function refreshFollowersOf(obsId) {
  const found = findRoomOfObsId(obsId);
  if (found) emitOverlayPeer(found.code, found.peer);
}
// Session 34 : lien OBS FIXE. Le lien copié est toujours http://localhost:3000/overlay.html#follow=<clé>.
// Chez un invité, la page overlay locale se branche sur le site de l'hôte (adresse mémorisée dans overlay-server.json,
// renseignée dans le lanceur > Options avancées, ou transmise par le bouton « Copier lien OBS »).
const OVERLAY_SERVER_FILE = path.join(__dirname, "overlay-server.json");
function readOverlayServer() {
  try {
    const value = String(JSON.parse(fs.readFileSync(OVERLAY_SERVER_FILE, "utf8")).server || "").trim().replace(/\/+$/, "");
    return /^https?:\/\/[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(value) ? value : "";
  } catch (error) { return ""; }
}
function overlayCors(req, res, next) {
  res.set({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Private-Network": "true" });
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}
app.use("/api/obs-avatar", overlayCors);
app.use("/api/overlay-server", overlayCors);
app.get("/api/overlay-server", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ success: true, server: readOverlayServer() });
});
app.post("/api/overlay-server", typeof express.text === "function" ? express.text({ type: "*/*", limit: "1kb" }) : (req, res, next) => next(), (req, res) => {
  res.set("Cache-Control", "no-store");
  const hostName = String(req.hostname || "");
  if (!/^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(hostName)) return res.status(403).json({ success: false, error: "Réservé au serveur local." });
  const value = String(typeof req.body === "string" ? req.body : "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(value) || /^https?:\/\/(localhost|127\.)/.test(value)) return res.status(400).json({ success: false, error: "Adresse invalide." });
  try { fs.writeFileSync(OVERLAY_SERVER_FILE, JSON.stringify({ server: value })); } catch (error) { return res.status(500).json({ success: false, error: "Écriture impossible." }); }
  res.json({ success: true, server: value });
});
app.get("/api/obs-avatar/:obsId", (req, res) => {
  res.set("Cache-Control", "no-store");
  const value = readObsAvatar(req.params.obsId);
  res.json({ success: true, avatar: value });
});
app.post("/api/obs-avatar/:obsId", typeof express.json === "function" ? express.json({ limit: "8mb" }) : (req, res, next) => next(), (req, res) => {
  res.set("Cache-Control", "no-store");
  const obsId = req.params.obsId;
  if (!OBS_ID_PATTERN.test(obsId)) return res.status(400).json({ success: false, error: "Clé OBS invalide." });
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const ok = (v) => typeof v === "string" && v.length <= MAX_OVERLAY_AVATAR_LENGTH && OVERLAY_AVATAR_PATTERN.test(v);
  const current = readObsAvatar(obsId) || { idle: "", talking: "" };
  const next = { idle: current.idle, talking: current.talking };
  if (body.clear === true) { next.idle = ""; next.talking = ""; }
  if (body.idle !== undefined) { if (body.idle !== "" && !ok(body.idle)) return res.status(400).json({ success: false, error: "Image « repos » invalide ou trop lourde." }); next.idle = body.idle; }
  if (body.talking !== undefined) { if (body.talking !== "" && !ok(body.talking)) return res.status(400).json({ success: false, error: "Image « parle » invalide ou trop lourde." }); next.talking = body.talking; }
  try {
    fs.mkdirSync(OBS_AVATAR_DIR, { recursive: true });
    const file = path.join(OBS_AVATAR_DIR, `${obsId}.json`);
    if (!next.idle && !next.talking) { try { fs.unlinkSync(file); } catch (error) { /* déjà absent */ } obsAvatarCache.set(obsId, null); }
    else { fs.writeFileSync(file, JSON.stringify(next)); obsAvatarCache.set(obsId, next); }
  } catch (error) {
    console.error("[obs-avatar]", error.message);
    return res.status(500).json({ success: false, error: "Enregistrement impossible sur le serveur." });
  }
  refreshFollowersOf(obsId);
  res.json({ success: true, avatar: obsAvatarCache.get(obsId) });
});

app.get("/api/version", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ ...buildInfo, sceneAllowed: process.env.SCENE_MODE !== "0", now: new Date().toISOString() });
});

// TURN gratuit de secours (Cloudflare) : utilisé seulement si la connexion directe est impossible.
const cloudflareTurn = createCloudflareTurn(loadCloudflareTurnConfig(__dirname) || {});
if (process.env.USE_TURN === "1") {
  console.log(fs.existsSync(path.join(__dirname, "turn.json"))
    ? "TURN activé : turn.json sera proposé aux navigateurs (secours si la connexion directe échoue)."
    : "USE_TURN=1 mais turn.json est introuvable : aucun TURN.");
}
if (cloudflareTurn.enabled) {
  console.log("TURN Cloudflare activé (secours si la connexion directe échoue).");
  cloudflareTurn.getIceServers().catch(() => {}); // préchauffage : le premier appel n'attend pas l'API
}

app.get("/ice-config", async (req, res) => {
  let turnServers = [];
  try { turnServers = turnServers.concat(await cloudflareTurn.getIceServers()); } catch (err) { /* secours seulement */ }
  // TURN_SERVERS (variable d'environnement) ou, à défaut, le fichier turn.json à la racine, mais SEULEMENT si le
  // serveur a été lancé par un lanceur « (avec TURN) » (USE_TURN=1). Les lanceurs habituels n'utilisent pas turn.json.
  let turnRaw = process.env.TURN_SERVERS || "";
  if (!turnRaw && process.env.USE_TURN === "1") { try { turnRaw = fs.readFileSync(path.join(__dirname, "turn.json"), "utf8"); } catch (err) { /* pas de fichier */ } }
  if (turnRaw) {
    try {
      const parsed = JSON.parse(turnRaw);
      if (Array.isArray(parsed)) turnServers = turnServers.concat(sanitizeIceServers(parsed));
      else console.error("TURN_SERVERS doit être un tableau JSON.");
    } catch (err) {
      console.error("TURN_SERVERS invalide (JSON attendu):", err.message);
    }
  }
  res.set("Cache-Control", "no-store");
  // Lanceur « (avec TURN) » : tout l'appel passe par le relais TURN (connexion directe désactivée).
  const forceRelay = shouldForceRelay(process.env, turnServers);
  res.json({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      ...turnServers,
    ],
    ...(forceRelay ? { iceTransportPolicy: "relay" } : {}),
  });
});

const rooms = new Map();

// V35.0 : raccourcis globaux Windows. La page publie ses combinaisons ; le lanceur les enregistre auprès de
// Windows (RegisterHotKey) et prévient le serveur quand l'une est pressée, même si OBS a le focus.
const globalShortcutCombos = new Map(); // socket.id -> [combos]
const GLOBAL_COMBO_PATTERN = /^(?:(?:Ctrl|Alt|Shift|Meta)\+){1,4}[A-Za-z0-9+._-]{1,24}$/;
function sanitizeGlobalCombos(value) {
  const out = [];
  (Array.isArray(value) ? value : []).forEach((combo) => {
    const clean = String(combo || "").trim().replace(/\s+/g, "");
    if (!GLOBAL_COMBO_PATTERN.test(clean) || clean.length > 80 || out.includes(clean)) return;
    out.push(clean);
  });
  return out.slice(0, 120);
}
function allGlobalCombos() {
  const set = new Set();
  for (const combos of globalShortcutCombos.values()) combos.forEach((combo) => set.add(combo));
  return [...set].sort();
}
app.get("/api/global-shortcuts", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ success: true, combos: allGlobalCombos(), launcher: req.get("x-wrtc-launcher") === "1" });
});
app.post("/api/global-shortcut", typeof express.text === "function" ? express.text({ type: "*/*", limit: "4kb" }) : (req, res, next) => next(), (req, res) => {
  res.set("Cache-Control", "no-store");
  const hostName = String(req.hostname || "");
  if (!/^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(hostName)) return res.status(403).json({ success: false, error: "Réservé au serveur local." });
  if (req.get("x-wrtc") !== "1") return res.status(403).json({ success: false, error: "En-tête X-WRTC manquant." });
  let data = null;
  try { data = JSON.parse(typeof req.body === "string" ? req.body : ""); } catch (error) { data = null; }
  const combo = data && typeof data.combo === "string" ? String(data.combo).trim().replace(/\s+/g, "") : "";
  if (!GLOBAL_COMBO_PATTERN.test(combo)) return res.status(400).json({ success: false, error: "Combinaison invalide." });
  io.emit("global-shortcut", { combo, at: Date.now() });
  res.json({ success: true, combo });
});

// V35.40 : jeu détecté par le lanceur de CE PC. Seules les pages qui présentent la clé de ce lanceur le reçoivent :
// les invités ne voient jamais à quoi l'hôte joue.
let gameState = { key: "", game: "", at: 0 };
const PC_KEY_PATTERN = /^[a-f0-9]{32}$/;
app.post("/api/game-state", typeof express.text === "function" ? express.text({ type: "*/*", limit: "4kb" }) : (req, res, next) => next(), (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!/^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(String(req.hostname || "")) || req.get("cf-connecting-ip") || req.get("x-wrtc") !== "1") {
    return res.status(403).json({ success: false });
  }
  let data = null;
  try { data = JSON.parse(req.body); } catch (error) { data = null; }
  if (!data || !PC_KEY_PATTERN.test(data.key)) return res.status(400).json({ success: false });
  const game = String(data.game || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
  gameState = { key: data.key, game, at: Date.now() };
  for (const s of io.sockets.sockets.values()) if (s.data.pcKey === data.key) s.emit("game-state", { game });
  res.json({ success: true });
});

// V35.0 : départ fiable depuis un téléphone. Quand la page se ferme, le navigateur peut couper Socket.io avant que
// « leave-room » ne parte ; sendBeacon envoie cette petite requête même pendant la fermeture. Le jeton est propre à
// chaque participant et ne permet que de le retirer de sa salle.
app.post("/api/leave", (req, res) => {
  res.set("Cache-Control", "no-store");
  const token = String(req.query.token || "");
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(204).end();
  const wantedRoom = String(req.query.room || "");
  let foundCode = "";
  let foundPeer = null;
  const scan = (code, room) => {
    if (!room || foundPeer) return;
    for (const peer of room.peers.values()) {
      if (peer.leaveToken === token) { foundCode = code; foundPeer = peer; return; }
    }
  };
  if (wantedRoom) scan(wantedRoom, rooms.get(wantedRoom));
  if (!foundPeer) for (const [code, room] of rooms) scan(code, room);
  if (foundPeer) {
    finalizePeerLeave(foundCode, foundPeer.id);
    console.log(`[-] ${foundPeer.name} a quitte ${foundCode} (balise de fermeture)`);
  }
  res.status(204).end();
});

// --- Transfert de fichiers temporaire (session 26) : voir transfer.js. Rien n'est conservé au-delà de la salle. ---
const transfers = createTransferManager({
  onExpire(record, reason) {
    const room = rooms.get(record.room);
    if (!room) return;
    const message = room.messages.find((m) => m.file && m.file.id === record.id);
    if (message) message.file = Object.assign({}, message.file, { expired: true });
    io.to(record.room).emit("file-expired", { id: record.id, reason });
    console.log(`[files] ${record.name} supprimé (${reason})`);
  },
});
transfers.wipeDir();
setInterval(() => transfers.sweep(), 60 * 1000).unref();

app.get("/api/files/config", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ maxBytes: transfers.maxBytes, ttlMs: transfers.ttlMs });
});

// Envoi : le corps de la requête est le fichier brut, autorisé par un jeton à usage unique obtenu via la socket (« file-offer »).
app.post("/api/files/upload/:token", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const token = String(req.params.token || "");
  const result = await transfers.receive(token, req);
  if (!result.ok) {
    if (!res.headersSent && !res.writableEnded && !req.destroyed) res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }
  const record = result.record;
  const room = rooms.get(record.room);
  const peer = room && room.peers.get(record.peerId);
  if (!room || !peer) {
    transfers.remove(record.id, "room-closed");
    return res.status(410).json({ success: false, error: "La salle n'existe plus." });
  }
  const message = {
    id: crypto.randomUUID(),
    from: record.peerId,
    name: peer.name,
    text: String(record.text || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, MAX_CHAT_MESSAGE_LENGTH),
    timestamp: Date.now(),
    file: transfers.publicView(record),
  };
  room.messages.push(message);
  pruneChatHistory(room);
  io.to(record.room).emit("chat-message", message);
  console.log(`[files] ${peer.name} a envoyé ${record.name} (${Math.round(record.size / 1024)} Ko) dans ${record.room}`);
  res.json({ success: true, id: record.id });
});

// Téléchargement : l'identifiant (128 bits aléatoires) fait office de lien privé. Toujours servi comme pièce jointe
// binaire : le navigateur n'interprète jamais le contenu (pas de page HTML ni de script servis depuis ce site).
app.get("/api/files/download/:id", (req, res) => {
  const record = transfers.get(String(req.params.id || ""));
  if (!record) return res.status(404).type("text/plain; charset=utf-8").send("Fichier expiré ou supprimé.");
  const asciiName = record.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  res.set({
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(record.name)}`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
    "Cache-Control": "no-store",
  });
  res.sendFile(record.path, { dotfiles: "allow", cacheControl: false, lastModified: false, etag: false }, (error) => {
    if (error && !res.headersSent) res.status(404).type("text/plain; charset=utf-8").send("Fichier expiré ou supprimé.");
  });
});

const SUGGESTION_COOLDOWN_MS = 60 * 1000;
const MAX_PENDING_SUGGESTIONS = 10;
const KICK_BLOCK_MS = 10 * 60 * 1000; // un participant expulsé ne peut pas revenir pendant 10 minutes
const MAX_ALLOWED_CLIENTS = 500;
// Session 26 : quand la signalisation d'un participant se coupe (tunnel, Wi-Fi, veille), il reste « en sursis » dans
// la salle ce temps-là. Son audio / vidéo P2P continue de circuler pendant ce temps ; s'il revient avec le même
// identifiant stable, il reprend sa place SANS que les autres le voient partir ni reconstruisent leurs connexions.
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 25 * 1000;
let joinSequence = 0; // ordre d'arrivée dans les salles (plus fiable qu'une date : deux événements peuvent tomber dans la même milliseconde)
const colorsStore = createColorsStore(path.join(__dirname, "data", "colors.json")); // couleurs définies, par pseudo (fichier très léger)
const leaveHandlers = new Map(); // socket.id -> fonction de départ (utilisée pour expulser un participant)

const ANONYMOUS_NAME = /^Anonyme \d{1,2}$/; // V35.47 : même règle que public/client.js

function cleanRoomName(value) {
  const raw = typeof value === "string" ? value : "";
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

function getRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, {
      peers: new Map(),
      sharing: new Map(),
      messages: [],
      name: "",
      createdAt: Date.now(),
      creatorId: null, // socket du créateur actuel (seul à pouvoir renommer la salle)
      creatorClientId: "", // identifiant stable du créateur : il retrouve son rôle s'il se reconnecte
      suggestions: new Map(), // propositions de nom en attente d'une réponse du créateur
      sounds: RoomSounds.emptySounds(), // V34.11 : sons imposés par le créateur (arrivée, départ, notification), en mémoire pour la durée de la salle
      locked: false, // salle verrouillée : seuls ceux déjà admis (ou le créateur) peuvent revenir
      allowedClientIds: new Set(), // identifiants stables déjà admis dans la salle (reconnexion possible malgré le verrou)
      kicked: new Map(), // identifiant stable expulsé -> fin du blocage (ms)
    });
  }
  return rooms.get(code);
}

// Session 30 : style de message choisi par l'expéditeur (police + couleur). Liste blanche stricte : jamais de CSS libre.
const CHAT_FONT_IDS = new Set(["default", "serif", "mono", "comic", "script", "impact", "rounded", "typewriter"]);
// Police installée chez l'expéditeur : « local:Nom ». Lettres, chiffres, espace, point, tiret : jamais de guillemet ni de CSS libre.
const CHAT_LOCAL_FONT_PATTERN = /^local:[\p{L}\p{N} ._\-]{1,60}$/u;
function cleanChatStyle(style) {
  if (!style || typeof style !== "object") return null;
  const out = {};
  if (typeof style.font === "string" && ((CHAT_FONT_IDS.has(style.font) && style.font !== "default") || CHAT_LOCAL_FONT_PATTERN.test(style.font))) out.font = style.font;
  if (typeof style.color === "string" && /^#[0-9a-fA-F]{6}$/.test(style.color)) out.color = style.color.toLowerCase();
  return Object.keys(out).length ? out : null;
}

// Identifiant de socket actuel d'un participant (l'identifiant public reste stable après une reconnexion).
function socketOf(room, id) {
  const peer = room && room.peers.get(id);
  return peer ? peer.socketId : id;
}

// Session 30 : liens OBS qui ne changent jamais. Une source OBS « suit » une personne (obsId) : elle montre la salle
// où cette personne se trouve actuellement, et attend tant qu'elle n'est dans aucun appel.
const OBS_ID_PATTERN = /^[a-f0-9]{16,32}$/;
function findRoomOfObsId(obsId) {
  for (const [code, room] of rooms) {
    for (const peer of room.peers.values()) if (peer.obsId === obsId) return { code, room, peer };
  }
  return null;
}
async function attachObsFollowers(code, peer) {
  if (!peer || !peer.obsId) return;
  const room = rooms.get(code);
  if (!room) return;
  const sockets = await io.in(`follow:${peer.obsId}`).fetchSockets();
  sockets.forEach((follower) => {
    follower.join(`overlay:${code}`);
    follower.emit("overlay-sync", { peers: [...room.peers.values()].map(overlayPeerView), selfId: overlayIdOf(peer), order: overlayOrderOf(room) });
  });
}
function detachObsFollowers(code, peer) {
  if (!peer || !peer.obsId) return;
  io.in(`follow:${peer.obsId}`).socketsLeave(`overlay:${code}`);
  io.to(`follow:${peer.obsId}`).emit("overlay-waiting");
}

// Session 30 / V35.0 : ordre des avatars identique pour tout le monde (ordre d'arrivée).
// Le glisser réservé au pseudo « Amé » est supprimé ; le glisser d'un avatar sert maintenant à créer une source OBS.
function currentAvatarOrder(room) {
  if (!Array.isArray(room.order)) room.order = [];
  room.order = room.order.filter((id) => room.peers.has(id));
  for (const id of room.peers.keys()) if (!room.order.includes(id)) room.order.push(id);
  return room.order.slice();
}
// Ordre des avatars exprimé en identifiants OBS publics (pour les sources OBS).
function overlayOrderOf(room) {
  return currentAvatarOrder(room).map((id) => (room.peers.get(id) ? overlayIdOf(room.peers.get(id)) : "")).filter(Boolean);
}
function emitAvatarOrder(code) {
  const room = rooms.get(code);
  if (!room) return;
  const order = currentAvatarOrder(room);
  io.to(code).emit("avatar-order", { order });
  io.to(`overlay:${code}`).emit("overlay-order", { order: order.map((id) => (room.peers.get(id) ? overlayIdOf(room.peers.get(id)) : "")).filter(Boolean) });
}

// Retire réellement un participant de la salle et prévient les autres (départ volontaire, ou fin du sursis).
function finalizePeerLeave(code, id) {
  const room = rooms.get(code);
  const leavingPeer = room && room.peers.get(id);
  if (!room || !leavingPeer) return;
  if (leavingPeer.graceTimer) { clearTimeout(leavingPeer.graceTimer); leavingPeer.graceTimer = null; }
  room.peers.delete(id);
  if (room.sharing.has(id)) {
    room.sharing.delete(id);
    io.to(code).emit("peer-screen-share", { id, sharing: false });
  }
  io.to(code).emit("peer-left", { id });
  detachObsFollowers(code, leavingPeer);
  emitAvatarOrder(code);
  if (room.creatorId === id) {
    // Le créateur part : le plus ancien participant restant devient responsable du nom de la salle.
    const next = room.peers.keys().next();
    room.creatorId = next.done ? null : next.value;
    room.suggestions.clear();
    if (room.creatorId) io.to(code).emit("room-owner", { id: room.creatorId });
  }
  room.suggestions.forEach((suggestion, key) => { if (suggestion.fromId === id) room.suggestions.delete(key); });
  io.to(`overlay:${code}`).emit("overlay-peer-left", { id: overlayIdOf(leavingPeer) });
  cleanupRoom(code);
}

function cleanupRoom(code) {
  const room = rooms.get(code);
  if (room && room.peers.size === 0) {
    transfers.removeRoom(code);
    rooms.delete(code);
    io.to(`overlay:${code}`).emit("overlay-ended");
  }
}

function isValidOverlayAvatar(value) {
  return typeof value === "string" &&
    value.length <= MAX_OVERLAY_AVATAR_LENGTH &&
    OVERLAY_AVATAR_PATTERN.test(value);
}

// Identifiant public et stable d'un participant (liens OBS individuels) : dérivé
// du clientId par hachage, donc il survit à une reconnexion sans jamais exposer
// le clientId lui-même (qui permettrait de reprendre la place du participant).
function overlayIdOf(peer) {
  // Session 30 : l'identifiant OBS public dérive de la clé OBS persistante de la personne (obsId, jamais diffusée) ;
  // il ne change donc plus d'une session ou d'un appel à l'autre. Sans obsId : ancien comportement (clientId).
  const source = peer.obsId ? `obs:${peer.obsId}` : (peer.clientId || `socket:${peer.socketId}`);
  return crypto.createHash("sha256").update(source).digest("hex").slice(0, 16);
}

// Ce que voit la source OBS : pseudo, avatar (images + animation) et état de parole.
function overlayPeerView(peer) {
  const imported = peer.obsId ? readObsAvatar(peer.obsId) : null;
  const avatar = imported ? { ...(peer.avatar || {}), idle: imported.idle || imported.talking, talking: imported.talking || imported.idle, mutedImage: "", deafenedImage: "" } : (peer.avatar || {});
  return {
    id: overlayIdOf(peer),
    name: peer.name,
    avatar,
    speaking: peer.speaking === true,
    muted: peer.muted === true,
    deafened: peer.deafened === true,
  };
}

function emitOverlayPeer(code, peer) {
  io.to(`overlay:${code}`).emit("overlay-peer", overlayPeerView(peer));
}

// Changement d'état micro / sourd seul (L5) : message léger, sans les images.
function emitOverlayAudio(code, peer) {
  io.to(`overlay:${code}`).emit("overlay-audio", {
    id: overlayIdOf(peer),
    muted: peer.muted === true,
    deafened: peer.deafened === true,
  });
}

// Changement de parole seul : message léger, sans renvoyer les images à chaque fois.
function emitOverlaySpeaking(code, peer) {
  io.to(`overlay:${code}`).emit("overlay-speaking", {
    id: overlayIdOf(peer),
    speaking: peer.speaking === true,
  });
}

io.on("connection", (socket) => {
  let currentRoom = null;
  let peerId = null;
  let lastChatAt = 0;

  // V35.0 : combinaisons que cette page veut recevoir même sans focus (via le lanceur Windows).
  socket.on("global-shortcuts", (payload) => {
    const combos = sanitizeGlobalCombos(payload && payload.combos);
    if (combos.length) globalShortcutCombos.set(socket.id, combos);
    else globalShortcutCombos.delete(socket.id);
  });

  socket.on("game-watch", (payload) => {
    const key = String((payload && payload.key) || "");
    if (!PC_KEY_PATTERN.test(key)) return;
    socket.data.pcKey = key;
    if (gameState.key === key && Date.now() - gameState.at < 30000) socket.emit("game-state", { game: gameState.game });
  });

  socket.on("join-room", (payload, callback) => {
    // Une charge nulle ou non objet (client malveillant) ne doit pas faire planter le serveur.
    const { roomCode, peerName, clientId, obsId } = payload && typeof payload === "object" ? payload : {};
    const respond = typeof callback === "function" ? callback : () => {};
    const code = (roomCode || "").trim();
    const cleanObsId = typeof obsId === "string" && OBS_ID_PATTERN.test(obsId) ? obsId : "";
    if (!code || code.length < 3) {
      return respond({ success: false, error: "Code de salle invalide." });
    }
    const stableId =
      typeof clientId === "string" && /^[\w-]{8,64}$/.test(clientId) ? clientId : "";

    // Salle verrouillée ou participant expulsé : refus AVANT toute modification de la salle.
    const existingRoom = rooms.get(code);
    if (existingRoom) {
      const blockedUntil = stableId ? existingRoom.kicked.get(stableId) : 0;
      if (blockedUntil && blockedUntil > Date.now()) {
        return respond({ success: false, code: "kicked", error: "Tu as été expulsé de cette salle par son créateur." });
      }
      if (blockedUntil) existingRoom.kicked.delete(stableId);
      if (existingRoom.locked) {
        const isCreatorBack = Boolean(stableId) && existingRoom.creatorClientId === stableId;
        const isKnown = Boolean(stableId) && (
          existingRoom.allowedClientIds.has(stableId) ||
          [...existingRoom.peers.values()].some((p) => p.clientId === stableId)
        );
        if (!isCreatorBack && !isKnown) {
          return respond({ success: false, code: "room-locked", error: "Cette salle est verrouillée par son créateur : personne ne peut plus entrer." });
        }
      }
    }

    // Ré-inscription depuis le même socket (reprise après une panne de pairs) :
    // on quitte proprement l'ancienne salle pour que les autres reconstruisent
    // leurs connexions avec nous.
    if (currentRoom) handleLeave();

    const room = getRoom(code);

    // Session 26 : même client déjà présent sous un autre socket (reconnexion après une coupure : l'ancien socket est
    // soit déjà en sursis, soit pas encore expiré). Il REPREND sa place avec le même identifiant public : les autres
    // ne reçoivent ni « parti » ni « arrivé » et gardent leurs connexions P2P (qui n'ont pas dépendu du serveur).
    let resumedPeer = null;
    if (stableId) {
      for (const candidate of room.peers.values()) {
        if (candidate.clientId === stableId) { resumedPeer = candidate; break; }
      }
    }
    if (resumedPeer) {
      const previousSocketId = resumedPeer.socketId;
      if (resumedPeer.graceTimer) { clearTimeout(resumedPeer.graceTimer); resumedPeer.graceTimer = null; }
      const offlineSeq = resumedPeer.offlineSeq;
      resumedPeer.offline = false;
      resumedPeer.offlineSeq = undefined;
      resumedPeer.socketId = socket.id;
      // Ceux arrivés PENDANT le sursis ne connaissent pas ce participant : ils doivent l'appeler comme un arrivant.
      if (offlineSeq !== undefined) {
        for (const other of room.peers.values()) {
          if (other !== resumedPeer && !other.offline && other.joinSeq > offlineSeq) {
            io.to(other.socketId).emit("peer-joined", { id: resumedPeer.id, name: resumedPeer.name, overlayId: overlayIdOf(resumedPeer) });
          }
        }
      }
      if (peerName) resumedPeer.name = peerName;
      peerId = resumedPeer.id;
      currentRoom = code;
      if (previousSocketId !== socket.id) {
        // L'ancien socket (s'il vit encore) ne doit plus rien retirer de la salle : on le coupe sans effet sur la salle.
        const oldSocket = io.sockets.sockets.get(previousSocketId);
        if (oldSocket) { try { oldSocket.disconnect(true); } catch (error) { /* déjà fermé */ } }
        leaveHandlers.delete(previousSocketId);
      }
      console.log(`[~] ${resumedPeer.name} reprend sa place dans ${code} (même client, sans coupure visible)`);
    } else {
      peerId = socket.id;
      currentRoom = code;
    }

    socket.join(code);
    if (stableId && room.allowedClientIds.size < MAX_ALLOWED_CLIENTS) room.allowedClientIds.add(stableId);
    if (!resumedPeer) {
      room.peers.set(peerId, {
        id: peerId,
        socketId: socket.id,
        joinSeq: ++joinSequence,
        clientId: stableId,
        obsId: resolveObsId(peerName, cleanObsId, (id) => Boolean(findRoomOfObsId(id))),
        name: peerName || "Anonyme",
        avatar: null,
        speaking: false,
        // V35.0 : jeton de départ pour la balise envoyée quand la page se ferme (téléphone compris).
        leaveToken: crypto.randomBytes(16).toString("hex"),
      });
    }
    if (resumedPeer && cleanObsId && !resumedPeer.obsId) resumedPeer.obsId = cleanObsId;
    if (resumedPeer && !resumedPeer.leaveToken) resumedPeer.leaveToken = crypto.randomBytes(16).toString("hex");
    const leaveToken = (room.peers.get(peerId) && room.peers.get(peerId).leaveToken) || "";
    emitOverlayPeer(code, room.peers.get(peerId));
    attachObsFollowers(code, room.peers.get(peerId)).catch(() => {});

    // Créateur de la salle : le premier arrivé ; il retrouve son rôle s'il revient avec le même identifiant.
    if (!room.creatorId || !room.peers.has(room.creatorId)) {
      room.creatorId = peerId;
      room.creatorClientId = stableId;
    } else if (stableId && room.creatorClientId === stableId && room.creatorId !== peerId) {
      room.creatorId = peerId;
      socket.to(code).emit("room-owner", { id: peerId });
    }

    const otherPeers = [...room.peers.values()]
      .filter((p) => p.id !== peerId)
      .map((p) => ({ id: p.id, name: p.name, overlayId: overlayIdOf(p) }));

    const sharingPeers = [...room.sharing.keys()];

    const overlayId = overlayIdOf(room.peers.get(peerId));
    // Reprise de place : personne n'a vu cette personne partir, personne ne doit la voir « arriver ».
    if (!resumedPeer) socket.to(code).emit("peer-joined", { id: peerId, name: peerName || "Anonyme", overlayId });
    setTimeout(() => emitAvatarOrder(code), 0);

    console.log(`[+] ${peerName || peerId} a rejoint ${code} (${room.peers.size} en ligne)`);
    const ownColor = ANONYMOUS_NAME.test(peerName || "")
      ? { color: hueToHex(crypto.randomInt(360)), defined: false } // teinte au hasard, toujours vive
      : colorsStore.ensure(peerName); // couleur définie, sinon couleur par défaut fixe et unique (enregistrée une fois)
    respond({
      success: true,
      resumed: Boolean(resumedPeer),
      peerId,
      overlayId,
      obsId: room.peers.get(peerId).obsId,
      order: currentAvatarOrder(room),
      otherPeers,
      sharingPeers,
      roomName: room.name || "",
      creatorId: room.creatorId,
      locked: room.locked === true,
      sounds: room.sounds || RoomSounds.emptySounds(),
      savedColor: ownColor.color,
      savedColorDefined: ownColor.defined,
      leaveToken,
      messages: room.messages.slice(-MAX_CHAT_HISTORY),
    });
  });

  // V36.21 : Amé peut de nouveau se placer entre les autres (elle seule, et seulement son propre avatar).
  socket.on("avatar-move", (data) => {
    const room = currentRoom ? rooms.get(currentRoom) : null;
    const peer = room && room.peers.get(peerId);
    if (!peer || String(peer.name).normalize("NFC").trim().toLowerCase() !== "amé") return;
    const targetId = data && data.targetId;
    const order = currentAvatarOrder(room);
    const from = order.indexOf(peerId);
    const to = order.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, peerId);
    room.order = order;
    emitAvatarOrder(currentRoom);
  });

  // Couleur DÉFINIE par la personne : enregistrée par pseudo dans data/colors.json (elle remplace la couleur par défaut).
  socket.on("save-color", (payload) => {
    if (payload && typeof payload === "object") colorsStore.set(payload.name, payload.color);
  });

  // Verrouiller / déverrouiller la salle : réservé au créateur. Verrouillée, plus personne de nouveau ne peut entrer
  // (ceux déjà admis qui perdent la connexion peuvent revenir).
  socket.on("lock-room", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const room = currentRoom ? rooms.get(currentRoom) : null;
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    if (room.creatorId !== peerId) return respond({ success: false, error: "Seul le créateur de la salle peut la verrouiller." });
    room.locked = payload && payload.locked === true;
    io.to(currentRoom).emit("room-locked", { locked: room.locked, by: peer.name });
    console.log(`[${currentRoom}] salle ${room.locked ? "verrouillée" : "déverrouillée"} par ${peer.name}`);
    respond({ success: true, locked: room.locked });
  });

  // Expulser un participant : réservé au créateur. L'expulsé est retiré de la salle (et de ses diffusions),
  // et ne peut pas revenir pendant KICK_BLOCK_MS.
  socket.on("kick-peer", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const room = currentRoom ? rooms.get(currentRoom) : null;
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    if (room.creatorId !== peerId) return respond({ success: false, error: "Seul le créateur de la salle peut expulser un participant." });
    const targetId = payload && typeof payload.peerId === "string" ? payload.peerId : "";
    if (targetId === peerId) return respond({ success: false, error: "Tu ne peux pas t'expulser toi-même." });
    const target = room.peers.get(targetId);
    if (!target) return respond({ success: false, error: "Ce participant n'est plus dans la salle." });
    if (target.clientId) room.kicked.set(target.clientId, Date.now() + KICK_BLOCK_MS);
    io.to(target.socketId).emit("kicked", { by: peer.name });
    const leave = leaveHandlers.get(target.socketId);
    if (leave) leave();
    console.log(`[${currentRoom}] ${target.name} expulsé par ${peer.name}`);
    respond({ success: true });
  });

  // V34.11 : le créateur impose les sons de la salle (arrivée, départ, notification) ; data "" = son d'origine.
  socket.on("room-sound-set", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    const room = rooms.get(currentRoom);
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) return respond({ success: false, error: "Salle introuvable." });
    if (room.creatorId !== peerId) return respond({ success: false, error: "Seul le créateur de la salle peut changer les sons." });
    if (!room.sounds) room.sounds = RoomSounds.emptySounds();
    const result = RoomSounds.setSound(room.sounds, payload && payload.kind, payload && typeof payload.data === "string" ? payload.data : undefined);
    if (!result.success) return respond(result);
    io.to(currentRoom).emit("room-sounds", { sounds: room.sounds, by: peer.name, kind: payload.kind });
    respond({ success: true });
  });

  // Renommer la salle : le nom est mémorisé côté serveur et diffusé à toute la salle (vide = nom automatique).
  socket.on("rename-room", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) {
      return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    }
    const room = rooms.get(currentRoom);
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) {
      return respond({ success: false, error: "Salle introuvable." });
    }
    if (room.creatorId !== peerId) {
      return respond({ success: false, error: "Seul le créateur de la salle peut la renommer. Tu peux proposer un nom." });
    }
    const name = cleanRoomName(payload?.name);
    room.name = name;
    io.to(currentRoom).emit("room-renamed", { name, by: peer.name });
    respond({ success: true, name });
  });

  // Un autre participant propose un nom : le créateur reçoit une notification et accepte ou refuse.
  // Limité à une proposition par minute et par participant.
  socket.on("suggest-room-name", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const room = currentRoom ? rooms.get(currentRoom) : null;
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    if (room.creatorId === peerId) return respond({ success: false, error: "Tu es le créateur : tu peux renommer directement." });
    const creator = room.peers.get(room.creatorId);
    if (!creator) return respond({ success: false, error: "Le créateur de la salle n'est pas là." });
    const name = cleanRoomName(payload?.name);
    if (!name) return respond({ success: false, error: "Le nom proposé est vide." });
    const nowMs = Date.now();
    const waitMs = SUGGESTION_COOLDOWN_MS - (nowMs - (peer.lastSuggestionAt || 0));
    if (waitMs > 0) {
      return respond({ success: false, error: `Une proposition par minute : réessaie dans ${Math.ceil(waitMs / 1000)} s.`, retryInMs: waitMs });
    }
    peer.lastSuggestionAt = nowMs;
    if (room.suggestions.size >= MAX_PENDING_SUGGESTIONS) room.suggestions.delete(room.suggestions.keys().next().value);
    const suggestionId = `${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    room.suggestions.set(suggestionId, { name, fromId: peerId, from: peer.name });
    io.to(socketOf(room, room.creatorId)).emit("room-name-suggestion", { suggestionId, name, from: peer.name, fromId: peerId });
    respond({ success: true, name });
  });

  // Réponse du créateur à une proposition.
  socket.on("answer-room-name", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const room = currentRoom ? rooms.get(currentRoom) : null;
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    if (room.creatorId !== peerId) return respond({ success: false, error: "Seul le créateur peut répondre à une proposition." });
    const suggestionId = typeof payload?.suggestionId === "string" ? payload.suggestionId : "";
    const suggestion = room.suggestions.get(suggestionId);
    if (!suggestion) return respond({ success: false, error: "Cette proposition n'est plus valable." });
    room.suggestions.delete(suggestionId);
    const accepted = payload?.accept === true;
    if (accepted) {
      room.name = suggestion.name;
      io.to(currentRoom).emit("room-renamed", { name: suggestion.name, by: suggestion.from });
    }
    if (room.peers.has(suggestion.fromId)) {
      io.to(socketOf(room, suggestion.fromId)).emit("room-name-suggestion-result", { accepted, name: suggestion.name });
    }
    respond({ success: true, accepted });
  });

  // V35.32 : scène partagée. Seul le créateur l'active ; chacun peut déplacer les tuiles.
  // V36.38 : YouTube partagé. Le verrou de l'hôte (mode scène) réserve aussi les commandes.
  socket.on("watch", (message) => {
    const room = currentRoom && rooms.get(currentRoom);
    if (!room || !message || !room.peers.has(peerId)) return;
    const state = () => {
      const w = room.watch;
      if (!w) return { t: "state" };
      const { at, ...rest } = w;
      return { ...rest, time: w.time + (w.playing ? (Date.now() - at) / 1000 : 0) };
    };
    // V36.39 : liste de lecture commune, modifiable et réordonnable.
    const queue = room.queue || (room.queue = []);
    const sendQueue = (to) => to.emit("watch-queue", queue);
    const play = (item) => {
      room.watch = { video: item.video, list: "", index: 0, time: 0, playing: true, at: Date.now(), uid: item.uid };
      io.to(currentRoom).emit("watch", state());
    };
    if (message.t === "sync" || (room.scene?.locked && room.creatorId !== peerId)) { sendQueue(socket); return socket.emit("watch", state()); }
    if (message.t === "add") {
      for (const video of (Array.isArray(message.videos) ? message.videos : []).slice(0, 50)) {
        if (queue.length >= 50 || typeof video !== "string" || !/^[\w-]{11}$/.test(video)) continue;
        const item = { uid: (room.queueNext = (room.queueNext || 0) + 1), video, title: "Vidéo " + video };
        queue.push(item);
        // Le titre arrive ensuite ; sans réseau, l'identifiant reste affiché.
        fetch("https://www.youtube.com/oembed?format=json&url=https://youtu.be/" + video, { signal: AbortSignal.timeout(4000) })
          .then((r) => r.json()).then((data) => { item.title = String(data.title || item.title).slice(0, 100); sendQueue(io.to(currentRoom)); })
          .catch(() => {});
      }
      return sendQueue(io.to(currentRoom));
    }
    const at = queue.findIndex((item) => item.uid === message.uid);
    if (message.t === "move" || message.t === "remove") {
      if (at < 0) return;
      const [item] = queue.splice(at, 1);
      if (message.t === "move" && Number.isInteger(message.to)) queue.splice(Math.max(0, Math.min(queue.length, message.to)), 0, item);
      return sendQueue(io.to(currentRoom));
    }
    if (message.t === "play") { if (at >= 0) play(queue[at]); return; }
    if (message.t === "ended") {
      if (!room.watch || room.watch.video !== message.video) return; // déjà passé à la suivante
      const next = queue[queue.findIndex((item) => item.uid === room.watch.uid) + 1];
      if (next) play(next);
      return;
    }
    if (message.t === "stop") room.watch = null;
    else if (message.t === "set") {
      const video = /^[\w-]{11}$/.test(message.video || "") ? message.video : "";
      const list = /^[\w-]{10,64}$/.test(message.list || "") ? message.list : "";
      if (!video && !list) return;
      const uid = video && room.watch?.video === video ? room.watch.uid : undefined;
      room.watch = { ...(uid ? { uid } : {}), video, list, index: Number.isInteger(message.index) && message.index >= 0 && message.index < 5000 ? message.index : 0,
        time: Number.isFinite(message.time) && message.time >= 0 ? message.time : 0, playing: message.playing === true, at: Date.now() };
    } else return;
    socket.to(currentRoom).emit("watch", state());
  });

  socket.on("scene", (message) => {
    const room = currentRoom && rooms.get(currentRoom);
    if (!room || !message || process.env.SCENE_MODE === "0") return;
    const scene = room.scene || (room.scene = { on: false, tiles: new Map(), locked: false, bg: { color: "", image: "" } });
    const state = () => ({ t: "state", on: scene.on, tiles: Object.fromEntries(scene.tiles), locked: scene.locked, bg: scene.bg, chroma: scene.chroma || {}, key: scene.key });
    const store = (id, layout) => {
      if (typeof id !== "string" || !/^(wb|[sc]:[\w-]{1,64}(:\d)?)$/.test(id) || !layout) return null;
      const clean = {};
      for (const field of ["x", "y", "w", "h"]) {
        const value = Number(layout[field]);
        if (!Number.isFinite(value) || value < 0 || value > 1) return null;
        clean[field] = value;
      }
      scene.tiles.delete(id); // réinsérée en dernier : l'ordre de la Map est l'ordre d'empilement
      if (scene.tiles.size >= 100) scene.tiles.delete(scene.tiles.keys().next().value);
      scene.tiles.set(id, clean);
      return clean;
    };
    if (message.t === "sync") return socket.emit("scene", state());
    if (message.t === "key") {
      const values = [message.threshold, message.smoothness];
      if (!scene.on || (scene.locked && room.creatorId !== peerId) || !values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) return;
      scene.key = { threshold: values[0], smoothness: values[1] };
      return socket.to(currentRoom).emit("scene", { t: "key", ...scene.key });
    }
    if (message.t === "chroma") {
      if (!scene.on || (scene.locked && room.creatorId !== peerId) || typeof message.id !== "string" || !/^s:[\w-]{1,64}:\d$/.test(message.id)) return;
      const chroma = scene.chroma || (scene.chroma = {});
      if (!(message.id in chroma) && Object.keys(chroma).length >= 100) return;
      chroma[message.id] = message.on === true;
      return socket.to(currentRoom).emit("scene", { t: "chroma", id: message.id, on: chroma[message.id] });
    }
    if (message.t === "tile") {
      // Verrou de l'hôte : un invité ne déplace plus une tuile déjà placée (il peut annoncer un nouveau partage).
      if (scene.locked && room.creatorId !== peerId && scene.tiles.has(message.id)) return;
      const layout = scene.on && store(message.id, message.layout);
      if (layout) socket.to(currentRoom).emit("scene", { t: "tile", id: message.id, layout });
      return;
    }
    if (room.creatorId !== peerId) return;
    if (message.t === "bg") {
      const color = /^#[0-9a-f]{6}$/i.test(message.color || "") ? message.color : "";
      const image = typeof message.image === "string" && message.image.length <= 2000000
        && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(message.image) ? message.image : "";
      scene.bg = { color, image };
      return io.to(currentRoom).emit("scene", { t: "bg", bg: scene.bg });
    }
    if (message.t === "lock") {
      scene.locked = scene.on && Boolean(message.locked);
      return io.to(currentRoom).emit("scene", { t: "lock", locked: scene.locked });
    }
    if (message.t !== "on" && message.t !== "off") return;
    scene.locked = false;
    scene.on = message.t === "on";
    scene.tiles.clear();
    if (scene.on) Object.entries(message.tiles || {}).slice(0, 100).forEach(([id, layout]) => store(id, layout));
    io.to(currentRoom).emit("scene", state());
  });

  // V36.30 : mode JDR, séparé du mode scène. Le MJ (créateur de la salle) décide ; le serveur fait respecter.
  socket.on("jdr", (message) => {
    const room = currentRoom && rooms.get(currentRoom);
    if (!room || !message || typeof message !== "object" || !room.peers.has(peerId)) return;
    const jdr = room.jdr || (room.jdr = { on: false, tokens: new Map(), bg: { color: "", image: "" }, next: 1 });
    const mj = room.creatorId === peerId;
    const me = room.peers.get(peerId);
    // Un joueur est retrouvé par son identifiant stable, même après une reconnexion.
    const keyOf = (peer) => peer.clientId || peer.id;
    const view = (token) => {
      const owner = [...room.peers.values()].find((p) => keyOf(p) === token.owner);
      const { owner: _hidden, sheet: _sheet, ...rest } = token;
      return { ...rest, owner: owner ? owner.id : "", ownerName: token.ownerName };
    };
    // V36.32 : les joueurs ne reçoivent jamais ce qui est caché ou derrière le rideau ; tout part un par un.
    const walls = jdr.walls || (jdr.walls = []);
    const at = (t) => ({ x: t.x * 1600, y: t.y * 900 });
    // V36.34 : avec la vision, un joueur ne reçoit que les pions en ligne de vue des siens.
    const seen = (token, peer) => peer.id === room.creatorId || (!jdr.curtain && !token.hidden && (!jdr.vision || token.owner === keyOf(peer)
      || [...jdr.tokens.values()].some((mine) => mine.owner === keyOf(peer) && !vision.crosses(at(mine), at(token), walls))));
    const sight = (peer) => [...jdr.tokens.values()].filter((t) => seen(t, peer)).map((t) => t.id).join();
    const state = (withBg, peer, isMj = peer.id === room.creatorId) => ({
      order: (jdr.order || []).map((o, i) => ({ ...o, current: i === jdr.turn, token: jdr.tokens.get(o.id) }))
        .filter((o) => o.token && seen(o.token, peer)).map(({ token: t, ...o }) => ({ ...o, name: t.name })),
      vision: Boolean(jdr.vision), walls: jdr.curtain && !isMj ? [] : walls,
      t: "state", on: jdr.on, curtain: Boolean(jdr.curtain),
      tokens: [...jdr.tokens.values()].filter((t) => seen(t, peer)).map(view),
      players: [...room.peers.values()].map((p) => ({ id: p.id, name: p.name })),
      ...(withBg ? { bg: jdr.curtain && !isMj ? { color: "", image: "" } : jdr.bg } : {}),
    });
    const broadcast = (withBg) => room.peers.forEach((p) => { p.jdrSeen = sight(p); io.to(socketOf(room, p.id)).emit("jdr", sheets(p)); io.to(socketOf(room, p.id)).emit("jdr", state(withBg, p)); });
    const color = (value) => (/^#[0-9a-f]{6}$/i.test(value || "") ? value : "");
    const picture = (value, max) => (typeof value === "string" && value.length <= max
      && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : "");
    const unit = (value, fallback) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback);
    // V36.36 : fiche (vie, inventaire, sorts, familier), visible du MJ et du seul joueur du personnage.
    const cleanSheet = (s) => ({
      hp: Number.isInteger(s?.hp) ? Math.max(-999, Math.min(9999, s.hp)) : 10,
      max: Number.isInteger(s?.max) ? Math.max(1, Math.min(9999, s.max)) : 10,
      // V36.37 : inventaire en liste ; l'ancien texte libre est repris ligne par ligne.
      items: (Array.isArray(s?.items) ? s.items : typeof s?.items === "string" ? s.items.split("\n").map((name) => ({ name, qty: 1 })) : [])
        .map((i) => ({ name: String(i?.name || "").trim().slice(0, 60), qty: Number.isInteger(i?.qty) ? Math.max(1, Math.min(999, i.qty)) : 1 }))
        .filter((i) => i.name).slice(0, 50),
      ...Object.fromEntries(["spells", "pet"].map((k) => [k, typeof s?.[k] === "string" ? s[k].slice(0, 1000) : ""])),
    });
    const sheets = (peer) => ({ t: "sheets", sheets: Object.fromEntries([...jdr.tokens.values()]
      .filter((t) => peer.id === room.creatorId || t.owner === keyOf(peer)).map((t) => [t.id, t.sheet])) });
    const create = (data) => {
      const name = String(data.name || "").trim().slice(0, 24);
      if (!name || jdr.tokens.size >= 40) return null;
      const n = jdr.next++;
      const id = `p${n}`;
      const px = unit(data.x, 0.08 + ((n - 1) % 10) * 0.09), py = unit(data.y, 0.5);
      const token = { id, name, x: px, y: py, angle: Number.isFinite(data.angle) ? ((Math.round(data.angle) % 360) + 360) % 360 : 0,
        owner: "", ownerName: "", locked: data.locked === true, canMove: data.canMove !== false, canRotate: data.canRotate !== false,
        range: Number.isInteger(data.range) && data.range >= 0 && data.range <= 20 ? data.range : 0, ax: px, ay: py,
        hidden: data.hidden === true, img: picture(data.img, 40000), sheet: cleanSheet(data.sheet) };
      jdr.tokens.set(id, token);
      return token;
    };
    if (message.t === "sync") {
      socket.emit("jdr", sheets(me));
      socket.emit("jdr", state(true, me));
      if (jdr.on) Object.values(jdr.videos || {}).forEach((video) => socket.emit("jdr", video));
      if (jdr.on && jdr.ambience) socket.emit("jdr", jdr.ambience);
      return;
    }
    if (message.t === "on" || message.t === "off") {
      if (!mj) return;
      jdr.on = message.t === "on";
      jdr.ambience = null;
      jdr.videos = {};
      return broadcast(true);
    }
    if (!jdr.on) return;
    const token = jdr.tokens.get(message.id);
    // V36.35 : dés tirés par le serveur, ping et sons du MJ.
    const everyone = (payload) => room.peers.forEach((p) => io.to(socketOf(room, p.id)).emit("jdr", payload));
    if (message.t === "roll") {
      const m = /^(\d{0,2})d(\d{1,4})([+-]\d{1,4})?$/.exec(String(message.dice || "").replace(/\s/g, "").toLowerCase());
      const count = m && Number(m[1] || 1), faces = m && Number(m[2]);
      if (!m || count < 1 || count > 20 || faces < 2 || faces > 1000) return;
      const rolls = Array.from({ length: count }, () => randomInt(1, faces + 1));
      const result = { t: "roll", name: me.name, dice: `${count}d${faces}${m[3] || ""}`, rolls,
        total: rolls.reduce((sum, r) => sum + r, Number(m[3] || 0)), secret: mj && message.secret === true };
      return result.secret ? socket.emit("jdr", result) : everyone(result);
    }
    if (message.t === "ping") {
      if ((!mj && jdr.curtain) || !Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
      return everyone({ t: "ping", x: unit(message.x, 0), y: unit(message.y, 0), name: me.name });
    }
    if (message.t === "sheet") {
      if (!token || !(mj || token.owner === keyOf(me))) return;
      token.sheet = cleanSheet(message.sheet);
      return room.peers.forEach((p) => io.to(socketOf(room, p.id)).emit("jdr", sheets(p)));
    }
    if (message.t === "give") {
      const to = jdr.tokens.get(message.to), item = token?.sheet.items[message.index];
      if (!item || !to || to === token || !(mj || (token.owner === keyOf(me) && seen(to, me)))) return;
      const same = to.sheet.items.find((i) => i.name === item.name);
      if (same ? same.qty >= 999 : to.sheet.items.length >= 50) return;
      if (same) same.qty++; else to.sheet.items.push({ name: item.name, qty: 1 });
      if (--item.qty < 1) token.sheet.items.splice(message.index, 1);
      return room.peers.forEach((p) => io.to(socketOf(room, p.id)).emit("jdr", sheets(p)));
    }
    if (message.t === "init") {
      if (!mj) return;
      if (message.action === "next") {
        jdr.order = (jdr.order || []).filter((o, i) => { const kept = jdr.tokens.has(o.id); if (!kept && i <= jdr.turn) jdr.turn--; return kept; });
        if (!jdr.order.length) return broadcast();
        jdr.turn = (jdr.turn + 1) % jdr.order.length;
        const active = jdr.tokens.get(jdr.order[jdr.turn].id);
        active.ax = active.x; active.ay = active.y; // sa portée repart d'ici
      } else {
        jdr.order = message.action === "roll" ? [...jdr.tokens.keys()].map((id) => ({ id, score: randomInt(1, 21) })).sort((a, b) => b.score - a.score) : [];
        jdr.turn = 0;
      }
      return broadcast();
    }
    if (message.t === "video") {
      if (!mj || !["ambience", "effect"].includes(message.slot)) return;
      const video = { t: "video", slot: message.slot, video: /^[\w-]{11}$/.test(message.video || "") ? message.video : "", id: jdr.next++ };
      jdr.videos = jdr.videos || {};
      if (video.slot === "ambience") jdr.videos.ambience = video;
      return everyone(video);
    }
    if (message.t === "sound") {
      if (!mj) return;
      if (!message.data) jdr.videos = {};
      const data = typeof message.data === "string" && message.data.length <= 2000000
        && /^data:audio\/[\w.-]+;base64,[A-Za-z0-9+/=]+$/.test(message.data) ? message.data : "";
      const sound = { t: "sound", data, loop: Boolean(data) && message.loop === true, id: jdr.next++ };
      // Seule une ambiance en boucle est gardée pour les arrivants ; un bruitage ne la remplace pas.
      if (sound.loop || !data) jdr.ambience = data ? sound : null;
      return everyone(sound);
    }
    if (message.t === "move" || message.t === "turn") {
      if (!token || !seen(token, me)) return;
      const move = message.t === "move";
      const allowed = mj || (token.owner === keyOf(me) && !token.locked && (move ? token.canMove : token.canRotate));
      const values = move ? [message.x, message.y] : [message.angle];
      // Refusé : le demandeur reçoit la vraie position et son pion revient à sa place.
      if (!allowed || !values.every(Number.isFinite)) return socket.emit("jdr", { t: "token", token: view(token) });
      if (move) {
        let x = Math.max(0, Math.min(1, message.x)), y = Math.max(0, Math.min(1, message.y));
        // V36.31 : un joueur reste dans la portée du tour (cases de 80 px sur le plateau 1600×900) ; le MJ passe outre.
        if (mj) { token.ax = x; token.ay = y; }
        else if (token.range) {
          const dx = (x - token.ax) * 1600, dy = (y - token.ay) * 900, far = Math.hypot(dx, dy), max = token.range * 80;
          if (far > max) { x = token.ax + (dx * max) / far / 1600; y = token.ay + (dy * max) / far / 900; }
        }
        // V36.34 : un joueur ne traverse ni mur ni porte fermée.
        if (!mj && vision.crosses(at(token), at({ x, y }), walls)) return socket.emit("jdr", { t: "token", token: view(token) });
        const clamped = x !== message.x || y !== message.y;
        token.x = x;
        token.y = y;
        if (clamped) socket.emit("jdr", { t: "token", token: view(token) });
      } else token.angle = ((Math.round(message.angle) % 360) + 360) % 360;
      room.peers.forEach((p) => {
        const now = sight(p);
        if (now !== p.jdrSeen) { p.jdrSeen = now; return io.to(socketOf(room, p.id)).emit("jdr", state(false, p)); }
        if (p.id !== peerId && seen(token, p)) io.to(socketOf(room, p.id)).emit("jdr", { t: "token", token: view(token) });
      });
      return;
    }
    if (!mj) return;
    if (message.t === "vision") { jdr.vision = message.on === true; return broadcast(); }
    if (message.t === "walls") { jdr.walls = vision.clean(message.walls); return broadcast(); }
    if (message.t === "add") { if (create(message)) broadcast(); return; }
    if (message.t === "curtain") { jdr.curtain = message.on === true; return broadcast(true); }
    // Appel d'une scène de la réserve du MJ : elle remplace le plateau.
    if (message.t === "load") {
      if (!Array.isArray(message.tokens)) return;
      const kept = new Map([...jdr.tokens.values()].map((t) => [t.name, t.sheet]));
      jdr.tokens.clear();
      jdr.order = [];
      message.tokens.slice(0, 40).forEach((data) => {
        const made = data && typeof data === "object" && create(data);
        const peer = made && data.ownerName && [...room.peers.values()].find((p) => p.name === data.ownerName);
        if (made && kept.has(made.name)) made.sheet = kept.get(made.name);
        if (made) made.ownerName = String(data.ownerName || "").slice(0, 40);
        if (peer) made.owner = keyOf(peer);
      });
      jdr.walls = vision.clean(message.walls);
      jdr.bg = { color: color(message.bg?.color), image: picture(message.bg?.image, 2000000) };
      return broadcast(true);
    }
    // Nouveau tour : la portée repart de la position actuelle de chacun.
    if (message.t === "turns") { jdr.tokens.forEach((t) => { t.ax = t.x; t.ay = t.y; }); return broadcast(); }
    if (message.t === "del") { if (jdr.tokens.delete(message.id)) broadcast(); return; }
    if (message.t === "set") {
      if (!token) return;
      for (const field of ["locked", "canMove", "canRotate", "hidden"]) if (typeof message[field] === "boolean") token[field] = message[field];
      if (Number.isInteger(message.range) && message.range >= 0 && message.range <= 20) {
        token.range = message.range;
        token.ax = token.x;
        token.ay = token.y;
      }
      if (typeof message.owner === "string") {
        const peer = room.peers.get(message.owner);
        token.owner = peer ? keyOf(peer) : "";
        token.ownerName = peer ? peer.name : "";
      }
      return broadcast();
    }
    if (message.t === "bg") {
      jdr.bg = { color: color(message.color), image: picture(message.image, 2000000) };
      broadcast(true);
    }
  });

  // V35.35 : objets du bac à sable de la scène (traits et images), gardés tant que la salle existe.
  socket.on("sbx", (message) => {
    const room = currentRoom && rooms.get(currentRoom);
    if (!room || !message || !room.scene?.on || process.env.SCENE_MODE === "0") return;
    const list = room.sbx || (room.sbx = new Map());
    if (message.t === "sync") return socket.emit("sbx", { t: "all", list: [...list.values()] });
    if (room.scene.locked && room.creatorId !== peerId) return;
    if (message.t === "move") {
      const item = list.get(message.id);
      if (!item || item.l || !["x", "y", "w", "h"].every((f) => Number.isFinite(message[f]) && Math.abs(message[f]) <= 100)) return;
      Object.assign(item, { x: message.x, y: message.y, w: message.w, h: message.h });
      return socket.to(currentRoom).emit("sbx", { t: "move", id: item.id, x: item.x, y: item.y, w: item.w, h: item.h });
    }
    if (message.t === "del") {
      const drop = (id) => { list.delete(id); [...list.values()].filter((o) => o.p === id).forEach((o) => drop(o.id)); };
      const held = (id) => list.get(id)?.l || [...list.values()].some((o) => o.p === id && held(o.id));
      if (!list.has(message.id) || held(message.id)) return;
      drop(message.id);
      return socket.to(currentRoom).emit("sbx", { t: "del", id: message.id });
    }
    const o = message.t === "put" && message.o;
    if (!o || !/^o-[a-z0-9]{6,24}$/.test(o.id) || !/^(|wb|o-[a-z0-9]{6,24}|[sc]:[\w-]{1,64}(:\d)?)$/.test(o.p) || typeof o.d !== "string") return;
    const image = o.k === "img";
    const held = list.get(o.id);
    if (held?.l && (o.l || held.by !== peerId)) return; // verrouillé : seul son auteur déverrouille
    if (image ? o.d.length > 1500000 || !/^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(o.d) : o.k === "web" ? o.d.length > 2000 || !/^https:\/\/[^\s"<>]+$/.test(o.d) : o.k === "text" ? !o.d || o.d.length > 200 : o.k !== "draw" || o.d.length > 8000 || !/^[-\d, ]+$/.test(o.d)) return;
    if (!list.has(o.id) && o.k === "web" && [...list.values()].filter((x) => x.k === "web").length >= 6) return;
    if (!list.has(o.id) && (list.size >= 600 || (image && [...list.values()].filter((x) => x.k === "img").length >= 30))) return;
    const clean = { id: o.id, k: o.k, p: o.p, d: o.d, c: /^#[0-9a-f]{6}$/i.test(o.c) ? o.c : "#ffd400", s: [2, 4, 8, 16].includes(o.s) ? o.s : 4, l: o.l === true, by: o.l === true ? peerId : "" };
    for (const field of ["x", "y", "w", "h"]) {
      const value = Number(o[field]);
      if (!Number.isFinite(value) || Math.abs(value) > 50) return;
      clean[field] = value;
    }
    list.set(clean.id, clean);
    socket.to(currentRoom).emit("sbx", { t: "put", o: clean });
  });

  // V35.20 : whiteboard, relayé à la salle et gardé en mémoire tant qu'elle existe.
  socket.on("wb", (op) => {
    if (currentRoom && op?.t === "view") {
      const room = io.sockets.adapter.rooms.get(currentRoom);
      if (!room || ![op.cx, op.cy, op.vw, op.x, op.y, op.w, op.h].every(Number.isFinite)) return;
      const view = { t: "view", peer: peerId, cx: op.cx, cy: op.cy, vw: op.vw, x: op.x, y: op.y, w: op.w, h: op.h, max: op.max === true };
      (room.wbViews ||= new Map()).set(peerId, view);
      return socket.to(currentRoom).emit("wb", view);
    }
    if (!currentRoom || !op || !["line", "img", "move", "set", "del", "clear", "sync"].includes(op.t)) return;
    const room = io.sockets.adapter.rooms.get(currentRoom);
    if (!room) return;
    room.wb = room.wb || [];
    if (op.t === "sync") {
      room.wbViews?.forEach((view) => socket.emit("wb", view));
      return room.wb.forEach((old) => socket.emit("wb", old));
    }
    // V35.46 : l'historique garde un seul élément par trait ("set") ou par image ("img").
    const point = (p, n) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);
    const id = typeof op.id === "string" ? op.id.slice(0, 64) : "ancien";
    const found = () => room.wb.findIndex((o) => o.id === id);
    if (op.t === "clear") room.wb = [];
    else if (op.t === "line") {
      if (!point(op.a, 2) || !point(op.b, 2)) return;
      let stroke = room.wb[found()];
      if (!stroke) room.wb.push(stroke = { t: "set", id, c: String(op.c).slice(0, 16), w: Number(op.w) || 5, segs: [] });
      if (stroke.t === "set") stroke.segs.push([...op.a, ...op.b]);
    } else if (op.t === "set") {
      if (!Array.isArray(op.segs) || op.segs.length > 20000 || !op.segs.every((g) => point(g, 4))) return;
      const stroke = { t: "set", id, c: String(op.c).slice(0, 16), w: Number(op.w) || 5, segs: op.segs };
      const i = found();
      if (i < 0) room.wb.push(stroke); else room.wb[i] = stroke;
    } else if (op.t === "del") {
      const i = found();
      if (i >= 0) room.wb.splice(i, 1);
    } else if (op.t === "move") {
      const image = room.wb[found()];
      if (!image || image.t !== "img") return;
      Object.assign(image, { x: Number(op.x), y: Number(op.y), w: Number(op.w), h: Number(op.h) || undefined });
    } else {
      room.wb.push({ ...op, id });
      if (room.wb.filter((o) => o.t === "img").length > 20) room.wb.splice(room.wb.findIndex((o) => o.t === "img"), 1);
    }
    // V35.45 : l'action est toujours transmise ; seul l'historique (pour les arrivants) est borné.
    let total = room.wb.reduce((n, o) => n + (o.segs ? o.segs.length : 0), 0);
    while (total > 20000) {
      const i = room.wb.findIndex((o) => o.segs);
      total -= room.wb[i].segs.length; room.wb.splice(i, 1);
    }
    socket.to(currentRoom).emit("wb", op);
  });

  socket.on("rename-peer", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) {
      return respond({ success: false, error: "Tu n'es pas dans une salle active." });
    }
    const proposedName = typeof payload?.name === "string" ? payload.name.trim() : "";
    if (!proposedName) {
      return respond({ success: false, error: "Le pseudo ne peut pas être vide." });
    }
    const room = rooms.get(currentRoom);
    const peer = room && room.peers.get(peerId);
    if (!peer) {
      return respond({ success: false, error: "Participant introuvable." });
    }
    peer.name = ANONYMOUS_NAME.test(proposedName) ? proposedName : proposedName.slice(0, 20);
    socket.to(currentRoom).emit("peer-renamed", { id: peerId, name: peer.name });
    emitOverlayPeer(currentRoom, peer);
    respond({ success: true, name: peer.name });
  });

  // Source OBS : un navigateur sans micro ni caméra qui observe une salle.
  socket.on("overlay-watch", (payload, callback) => {
    // Une charge nulle ou non objet (client malveillant) ne doit pas faire planter le serveur.
    const { roomCode, follow } = payload && typeof payload === "object" ? payload : {};
    const respond = typeof callback === "function" ? callback : () => {};
    // Lien stable : on suit une personne (obsId) et non un code de salle.
    if (typeof follow === "string" && OBS_ID_PATTERN.test(follow)) {
      socket.join(`follow:${follow}`);
      socket.emit("overlay-prefs", { names: !obsWithoutNames.has(follow) });
      const found = findRoomOfObsId(follow);
      if (!found) return respond({ success: true, waiting: true, peers: [] });
      socket.join(`overlay:${found.code}`);
      return respond({ success: true, peers: [...found.room.peers.values()].map(overlayPeerView), selfId: overlayIdOf(found.peer), order: overlayOrderOf(found.room) });
    }
    const code = typeof roomCode === "string" ? roomCode.trim() : "";
    if (!ROOM_CODE_PATTERN.test(code)) {
      return respond({ success: false, error: "Code de salle invalide." });
    }
    const room = rooms.get(code);
    if (!room) {
      return respond({ success: false, error: "Salle introuvable : lance d'abord l'appel." });
    }
    socket.join(`overlay:${code}`);
    respond({ success: true, peers: [...room.peers.values()].map(overlayPeerView), order: overlayOrderOf(room) });
  });

  socket.on("overlay-names", (data) => {
    const obsId = data && String(data.obsId || "");
    if (!obsId || !OBS_ID_PATTERN.test(obsId)) return;
    if (data.visible === false) {
      if (obsWithoutNames.size >= 1000) obsWithoutNames.delete(obsWithoutNames.values().next().value);
      obsWithoutNames.add(obsId);
    } else obsWithoutNames.delete(obsId);
    io.to(`follow:${obsId}`).emit("overlay-prefs", { names: data.visible !== false });
  });

  socket.on("overlay-state-update", (data) => {
    if (!currentRoom || !peerId || !data || typeof data !== "object") return;
    const room = rooms.get(currentRoom);
    const peer = room && room.peers.get(peerId);
    if (!peer) return;
    const wasSpeaking = peer.speaking;
    if (typeof data.speaking === "boolean") peer.speaking = data.speaking;
    const audioChanged = (typeof data.muted === "boolean" && data.muted !== peer.muted) ||
      (typeof data.deafened === "boolean" && data.deafened !== peer.deafened);
    if (typeof data.muted === "boolean") peer.muted = data.muted;
    if (typeof data.deafened === "boolean") peer.deafened = data.deafened;
    if (data.type === "audio-state") {
      if (audioChanged) emitOverlayAudio(currentRoom, peer);
      return;
    }
    if (data.type === "avatar-profile") {
      peer.avatar = {
        idle: isValidOverlayAvatar(data.idle) ? data.idle : "",
        talking: isValidOverlayAvatar(data.talking) ? data.talking : "",
        mutedImage: isValidOverlayAvatar(data.mutedImage) ? data.mutedImage : "",
        deafenedImage: isValidOverlayAvatar(data.deafenedImage) ? data.deafenedImage : "",
        bounce: data.bounce === true,
        dimIdle: data.dimIdle === true,
        anim: AvatarAnim.normalize(data.anim),
        color: typeof data.color === "string" && /^#[0-9a-f]{6}$/i.test(data.color) ? data.color.toLowerCase() : "",
      };
      emitOverlayPeer(currentRoom, peer);
    } else if (peer.speaking !== wasSpeaking) {
      emitOverlaySpeaking(currentRoom, peer);
    }
  });

  socket.on("signal", (payload) => {
    if (!currentRoom || !peerId || !payload || typeof payload !== "object") return;
    const { to, data } = payload;
    // Le destinataire doit être un pair de CETTE salle : un identifiant arbitraire serait aussi
    // un nom de « room » Socket.io (autre salle, canal overlay) et recevrait le message.
    if (typeof to !== "string" || to === peerId) return;
    const room = rooms.get(currentRoom);
    if (!room || !room.peers.has(to)) return;
    io.to(socketOf(room, to)).emit("signal", { from: peerId, data });
  });

  socket.on("broadcast", (data) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit("broadcast", { from: peerId, data });
  });

  socket.on("screen-share-start", () => {
    if (!currentRoom || !peerId) return;
    const room = rooms.get(currentRoom);
    if (room) {
      room.sharing.set(peerId, true);
      socket.to(currentRoom).emit("peer-screen-share", { id: peerId, sharing: true });
      console.log(`[${currentRoom}] ${peerId} a commencé le partage d'écran`);
    }
  });

  socket.on("screen-share-stop", () => {
    if (!currentRoom || !peerId) return;
    const room = rooms.get(currentRoom);
    if (room) {
      room.sharing.delete(peerId);
      socket.to(currentRoom).emit("peer-screen-share", { id: peerId, sharing: false });
      console.log(`[${currentRoom}] ${peerId} a arrêté le partage d'écran`);
    }
  });

  // Envoi de fichier : réservation (taille, quotas) puis jeton à usage unique pour le téléversement HTTP.
  socket.on("file-offer", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) return respond({ success: false, error: "Tu n'es pas dans une salle." });
    const data = payload && typeof payload === "object" ? payload : {};
    const result = transfers.offer(currentRoom, peerId, data);
    if (!result.ok) return respond({ success: false, error: result.error });
    respond({ success: true, token: result.token, maxBytes: result.maxBytes });
  });

  socket.on("file-cancel", (payload) => {
    if (payload && typeof payload.token === "string") transfers.cancelOffer(payload.token);
  });

  // L'expéditeur (ou le créateur de la salle) peut retirer un fichier avant son expiration.
  socket.on("file-delete", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) return respond({ success: false, error: "Tu n'es pas dans une salle." });
    const record = payload && typeof payload.id === "string" ? transfers.get(payload.id) : null;
    const room = rooms.get(currentRoom);
    if (!record || record.room !== currentRoom || !room) return respond({ success: false, error: "Fichier déjà supprimé." });
    if (record.peerId !== peerId && room.creatorId !== peerId) return respond({ success: false, error: "Seul l'expéditeur peut retirer ce fichier." });
    transfers.remove(record.id, "removed");
    respond({ success: true });
  });

  socket.on("chat-message", (payload, callback) => {
    // Une charge nulle ou non objet (client malveillant) ne doit pas faire planter le serveur.
    const { text = "", image = "", file = null, style = null } = payload && typeof payload === "object" ? payload : {};
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) {
      return respond({ success: false, error: "Tu n'es pas dans une salle." });
    }
    const cleanFile = file ? cleanChatFile(file) : null;
    if (file && !cleanFile) {
      return respond({ success: false, error: "Fichier invalide ou trop volumineux (2 Mo maximum)." });
    }
    if (typeof text !== "string") {
      return respond({ success: false, error: "Message invalide." });
    }
    const cleanText = text
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim()
      .slice(0, MAX_CHAT_MESSAGE_LENGTH);
    if (image && !isValidChatImage(image)) {
      return respond({ success: false, error: "Image invalide ou trop volumineuse." });
    }
    if (!cleanText && !image && !cleanFile) {
      return respond({ success: false, error: "Le message est vide." });
    }

    const now = Date.now();
    if (now - lastChatAt < CHAT_RATE_LIMIT_MS) {
      return respond({ success: false, error: "Trop de messages, attends un instant." });
    }

    const room = rooms.get(currentRoom);
    const peer = room && room.peers.get(peerId);
    if (!room || !peer) {
      return respond({ success: false, error: "Salle introuvable." });
    }

    lastChatAt = now;
    const message = {
      id: crypto.randomUUID(),
      from: peerId,
      name: peer.name,
      text: cleanText,
      timestamp: now,
    };
    if (image) message.image = image;
    if (cleanFile) message.file = cleanFile;
    const cleanStyle = cleanChatStyle(style);
    if (cleanStyle) message.style = cleanStyle;
    room.messages.push(message);
    pruneChatHistory(room);

    io.to(currentRoom).emit("chat-message", message);
    respond({ success: true });
  });

  // Session 30 : modifier un message déjà envoyé (flèche haut dans le champ de saisie). Seul l'auteur peut modifier ;
  // le texte seulement (pas les pièces jointes) ; l'historique de la salle est mis à jour pour les arrivants tardifs.
  socket.on("chat-edit", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) return respond({ success: false, error: "Tu n'es pas dans une salle." });
    const { id = "", text = "" } = payload && typeof payload === "object" ? payload : {};
    if (typeof id !== "string" || typeof text !== "string") return respond({ success: false, error: "Modification invalide." });
    const room = rooms.get(currentRoom);
    const message = room && room.messages.find((candidate) => candidate.id === id);
    if (!message) return respond({ success: false, error: "Message introuvable." });
    if (message.from !== peerId) return respond({ success: false, error: "Tu ne peux modifier que tes messages." });
    const cleanText = text
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim()
      .slice(0, MAX_CHAT_MESSAGE_LENGTH);
    if (!cleanText && !message.image && !message.file) return respond({ success: false, error: "Le message est vide." });
    message.text = cleanText;
    message.edited = true;
    io.to(currentRoom).emit("chat-edited", { id: message.id, text: cleanText });
    respond({ success: true });
  });

  // J1 : murmure = message texte privé vers un seul participant de la même salle.
  // Canal séparé de « chat-message » exprès : un murmure n'entre jamais dans room.messages,
  // donc il ne peut pas réapparaître dans l'historique envoyé à un arrivant.
  socket.on("whisper", (payload, callback) => {
    // Une charge nulle ou non objet (client malveillant) ne doit pas faire planter le serveur.
    const { to, text = "", style = null } = payload && typeof payload === "object" ? payload : {};
    const respond = typeof callback === "function" ? callback : () => {};
    if (!currentRoom || !peerId) {
      return respond({ success: false, error: "Tu n'es pas dans une salle." });
    }
    if (typeof to !== "string" || typeof text !== "string") {
      return respond({ success: false, error: "Murmure invalide." });
    }
    if (to === peerId) {
      return respond({ success: false, error: "Tu ne peux pas te murmurer à toi-même." });
    }
    const cleanText = text
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim()
      .slice(0, MAX_CHAT_MESSAGE_LENGTH);
    if (!cleanText) {
      return respond({ success: false, error: "Le message est vide." });
    }

    const now = Date.now();
    if (now - lastChatAt < CHAT_RATE_LIMIT_MS) {
      return respond({ success: false, error: "Trop de messages, attends un instant." });
    }

    const room = rooms.get(currentRoom);
    const sender = room && room.peers.get(peerId);
    if (!room || !sender) {
      return respond({ success: false, error: "Salle introuvable." });
    }
    // Le destinataire doit être un pair de CETTE salle : on ne route jamais vers un identifiant
    // arbitraire (un nom de salle ou de canal overlay est aussi un nom de « room » Socket.io).
    const target = room.peers.get(to);
    if (!target) {
      return respond({ success: false, error: "Ce participant n'est plus dans la salle." });
    }

    lastChatAt = now;
    const message = {
      id: crypto.randomUUID(),
      from: peerId,
      to,
      name: sender.name,
      toName: target.name,
      text: cleanText,
      timestamp: now,
      private: true,
    };
    const whisperStyle = cleanChatStyle(style);
    if (whisperStyle) message.style = whisperStyle;
    io.to(target.socketId).emit("whisper", message);
    socket.emit("whisper", message);
    respond({ success: true });
  });

  socket.on("leave-room", () => {
    handleLeave();
  });

  socket.on("disconnect", (reason) => {
    globalShortcutCombos.delete(socket.id);
    if (currentRoom && peerId) {
      const room = rooms.get(currentRoom);
      const peer = room && room.peers.get(peerId);
      const transport = socket.conn && socket.conn.transport ? socket.conn.transport.name : "?";
      const via = socket.handshake && socket.handshake.headers && (socket.handshake.headers["cf-connecting-ip"] ? "tunnel" : "direct");
      logDisconnect({ room: currentRoom, name: peer ? peer.name : "?", reason, transport, via: via || "?" });
      console.log(`[!] coupure de ${peer ? peer.name : peerId} (${currentRoom}) : ${reason} · transport ${transport} · ${via || "?"}`);
      // Session 26 : coupure RÉSEAU (pas un départ voulu) d'un client identifié : sursis. Les autres ne voient rien tant
      // qu'il revient à temps ; son média P2P n'a pas besoin du serveur et continue de circuler.
      const voluntary = reason === "client namespace disconnect" || reason === "server namespace disconnect";
      if (peer && peer.socketId === socket.id && peer.clientId && !voluntary) {
        const code = currentRoom;
        const id = peerId;
        peer.offline = true;
        peer.offlineSeq = joinSequence;
        peer.graceTimer = setTimeout(() => {
          const stillRoom = rooms.get(code);
          const stillPeer = stillRoom && stillRoom.peers.get(id);
          if (stillPeer && stillPeer.offline) {
            console.log(`[-] ${stillPeer.name} n'est pas revenu dans ${code} (sursis de ${RECONNECT_GRACE_MS / 1000} s écoulé)`);
            finalizePeerLeave(code, id);
          }
        }, RECONNECT_GRACE_MS);
        try { socket.leave(code); } catch (error) { /* socket déjà fermé */ }
        currentRoom = null;
        peerId = null;
        leaveHandlers.delete(socket.id);
        return;
      }
    }
    handleLeave();
    leaveHandlers.delete(socket.id);
  });

  leaveHandlers.set(socket.id, handleLeave);

  function handleLeave() {
    if (!currentRoom || !peerId) return;
    const code = currentRoom;
    const id = peerId;
    const room = rooms.get(code);
    const peer = room && room.peers.get(id);
    // Se désabonner des diffusions de la salle (chat, états…) : sinon un socket parti ou expulsé continuerait de les recevoir.
    try { socket.leave(code); } catch (error) { /* socket déjà fermé */ }
    currentRoom = null;
    peerId = null;
    // Un autre socket a repris la place de ce participant (reconnexion) : il n'y a rien à retirer.
    if (peer && peer.socketId !== socket.id) return;
    finalizePeerLeave(code, id);
    console.log(`[-] ${id} a quitte ${code}`);
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`\n  ERREUR : le port ${PORT} est deja utilise.`);
    console.error("  Une ancienne instance (ou une autre copie) tourne peut-etre deja.");
    console.error(`  Verifie http://localhost:${PORT}/api/version avant de continuer.`);
    console.error(`  Puis arrete l'ancien processus et relance npm start depuis ${__dirname}.\n`);
    process.exit(1);
  }
  throw error;
});

server.listen(PORT, () => {
  const dirtySuffix = buildInfo.dirty ? " (+ modifications locales)" : "";
  console.log(`\n  Webrtc ${buildInfo.label}`);
  console.log(`  Dossier : ${buildInfo.directory}`);
  console.log(`  Branche : ${buildInfo.branch} @ ${buildInfo.commit}${dirtySuffix}`);
  console.log(`  URL     : http://localhost:${PORT}`);
  console.log(`  Version : http://localhost:${PORT}/api/version\n`);
});

// Préchauffe le cache de compression : la première personne qui se connecte ne paie pas la compression.
setTimeout(() => {
  try {
    const files = fs.readdirSync(PUBLIC_DIR).filter((name) => COMPRESSIBLE[path.extname(name).toLowerCase()]).map((name) => path.join(PUBLIC_DIR, name));
    files.push(SOCKET_CLIENT_FILE);
    for (const file of files) {
      const mtime = Math.floor(fs.statSync(file).mtimeMs);
      compressedBody(file, mtime, "br");
      compressedBody(file, mtime, "gzip");
    }
  } catch (error) { /* sans importance : compression à la demande */ }
}, 50);
