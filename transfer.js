// Transfert de fichiers TEMPORAIRE (session 26).
//
// Principe : ce n'est PAS un espace de stockage. Un fichier envoyé dans le chat est écrit dans un dossier temporaire
// du serveur, téléchargeable par les gens de la salle, puis SUPPRIMÉ :
//   - à l'expiration (TRANSFER_TTL_MIN, 30 min par défaut) ;
//   - quand la salle se vide ;
//   - quand l'expéditeur le retire ;
//   - au démarrage du serveur (le dossier est vidé).
// Quotas : taille par fichier, total par salle, total serveur. Rien n'est jamais conservé au-delà de la salle.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const MB = 1024 * 1024;

function sanitizeFileName(value) {
  const raw = typeof value === "string" ? value : "";
  const clean = raw.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, "_").replace(/^\.+/, "").trim().slice(0, 120);
  return clean || "";
}

function createTransferManager(options = {}) {
  const dir = options.dir || path.join(os.tmpdir(), "webrtc-call-transfer");
  const maxBytes = options.maxBytes || (Number(process.env.TRANSFER_MAX_MB) || 500) * MB; // 500 Mo en local ; le client se limite à 100 Mo via le tunnel Cloudflare
  const ttlMs = options.ttlMs || (Number(process.env.TRANSFER_TTL_MIN) || 30) * 60 * 1000;
  const roomQuota = options.roomQuota || (Number(process.env.TRANSFER_ROOM_MB) || 500) * MB;
  const totalQuota = options.totalQuota || (Number(process.env.TRANSFER_TOTAL_MB) || 2048) * MB;
  const offerTtlMs = options.offerTtlMs || 10 * 60 * 1000;
  const maxOffersPerPeer = options.maxOffersPerPeer || 3;
  const onExpire = typeof options.onExpire === "function" ? options.onExpire : () => {};

  const transfers = new Map(); // id -> enregistrement terminé
  const offers = new Map(); // jeton d'envoi -> réservation
  const undeleted = new Set(); // fichiers dont la suppression a échoué (Windows : fichier encore ouvert) : on réessaie

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Au démarrage : rien ne doit survivre à un redémarrage du serveur.
  function wipeDir() {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (error) { /* dossier verrouillé : on réessaiera au balayage */ }
    ensureDir();
  }

  function reservedBytes(room) {
    let total = 0;
    transfers.forEach((t) => { if (!room || t.room === room) total += t.size; });
    offers.forEach((o) => { if (!room || o.room === room) total += o.size; });
    return total;
  }

  function offer(room, peerId, meta = {}) {
    const name = sanitizeFileName(meta.name);
    const size = Number(meta.size);
    if (!name) return { ok: false, error: "Nom de fichier invalide." };
    if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "Fichier vide ou taille inconnue." };
    if (size > maxBytes) {
      return { ok: false, error: `Fichier trop lourd (${Math.round(size / MB)} Mo, maximum ${Math.round(maxBytes / MB)} Mo).` };
    }
    let pending = 0;
    offers.forEach((o) => { if (o.peerId === peerId) pending += 1; });
    if (pending >= maxOffersPerPeer) return { ok: false, error: "Trop d'envois en cours, attends la fin des précédents." };
    if (reservedBytes(room) + size > roomQuota) {
      return { ok: false, error: `Espace de transfert de la salle plein (${Math.round(roomQuota / MB)} Mo). Il se libère à l'expiration des fichiers.` };
    }
    if (reservedBytes() + size > totalQuota) {
      return { ok: false, error: "Espace de transfert du serveur plein, réessaie dans quelques minutes." };
    }
    const token = crypto.randomBytes(16).toString("hex");
    const type = typeof meta.type === "string" ? meta.type.slice(0, 100) : "";
    offers.set(token, { token, room, peerId, name, size, type, text: typeof meta.text === "string" ? meta.text : "", at: Date.now() });
    return { ok: true, token, maxBytes };
  }

  function cancelOffer(token) {
    offers.delete(token);
  }

  // Reçoit le corps de la requête HTTP (flux) et l'écrit dans le dossier temporaire. Le jeton ne sert qu'une fois.
  function receive(token, req) {
    return new Promise((resolve) => {
      const reservation = offers.get(token);
      if (!reservation) return resolve({ ok: false, status: 404, error: "Envoi inconnu ou expiré." });
      offers.delete(token);
      const declared = Number(req.headers["content-length"]);
      if (Number.isFinite(declared) && declared > reservation.size) {
        return resolve({ ok: false, status: 413, error: "Le fichier dépasse la taille annoncée." });
      }
      try { ensureDir(); } catch (error) { return resolve({ ok: false, status: 500, error: "Dossier temporaire inaccessible." }); }
      const id = crypto.randomBytes(16).toString("hex");
      const filePath = path.join(dir, id + ".part");
      const out = fs.createWriteStream(filePath, { flags: "wx" });
      let received = 0;
      let settled = false;
      const fail = (status, error) => {
        if (settled) return;
        settled = true;
        try { req.unpipe(out); } catch (e) { /* déjà détaché */ }
        out.destroy();
        removeFile(filePath);
        resolve({ ok: false, status, error });
      };
      req.on("data", (chunk) => {
        received += chunk.length;
        if (received > reservation.size) {
          fail(413, "Le fichier dépasse la taille annoncée.");
          try { req.destroy(); } catch (e) { /* connexion déjà fermée */ }
        }
      });
      req.on("aborted", () => fail(499, "Envoi interrompu."));
      req.on("error", () => fail(499, "Envoi interrompu."));
      out.on("error", () => fail(500, "Écriture impossible."));
      out.on("finish", () => {
        if (settled) return;
        if (received === 0) return fail(400, "Fichier vide.");
        settled = true;
        const finalPath = path.join(dir, id);
        try {
          fs.renameSync(filePath, finalPath);
        } catch (error) {
          removeFile(filePath);
          return resolve({ ok: false, status: 500, error: "Écriture impossible." });
        }
        const record = {
          id,
          room: reservation.room,
          peerId: reservation.peerId,
          name: reservation.name,
          size: received,
          type: reservation.type,
          text: reservation.text,
          path: finalPath,
          createdAt: Date.now(),
          expiresAt: Date.now() + ttlMs,
          timer: null,
        };
        record.timer = setTimeout(() => remove(id, "expired"), ttlMs);
        if (record.timer.unref) record.timer.unref();
        transfers.set(id, record);
        resolve({ ok: true, record });
      });
      req.pipe(out);
    });
  }

  function removeFile(filePath) {
    fs.unlink(filePath, (error) => {
      if (error && error.code !== "ENOENT") undeleted.add(filePath);
    });
  }

  function publicView(record) {
    return {
      transfer: true,
      id: record.id,
      name: record.name,
      size: record.size,
      type: record.type,
      expiresAt: record.expiresAt,
    };
  }

  function get(id) {
    const record = typeof id === "string" ? transfers.get(id) : null;
    if (!record) return null;
    if (record.expiresAt <= Date.now()) { remove(id, "expired"); return null; }
    return record;
  }

  function remove(id, reason = "removed") {
    const record = transfers.get(id);
    if (!record) return false;
    transfers.delete(id);
    if (record.timer) clearTimeout(record.timer);
    removeFile(record.path);
    try { onExpire(record, reason); } catch (error) { /* le serveur ne doit pas tomber pour une notification */ }
    return true;
  }

  function removeRoom(room, reason = "room-closed") {
    [...transfers.values()].filter((t) => t.room === room).forEach((t) => remove(t.id, reason));
    [...offers.entries()].forEach(([token, o]) => { if (o.room === room) offers.delete(token); });
  }

  // Balayage périodique : réservations jamais honorées, fichiers dont la suppression avait échoué, orphelins du dossier.
  function sweep() {
    const now = Date.now();
    offers.forEach((o, token) => { if (now - o.at > offerTtlMs) offers.delete(token); });
    transfers.forEach((t) => { if (t.expiresAt <= now) remove(t.id, "expired"); });
    [...undeleted].forEach((filePath) => {
      fs.unlink(filePath, (error) => { if (!error || error.code === "ENOENT") undeleted.delete(filePath); });
    });
    try {
      const known = new Set([...transfers.values()].map((t) => path.basename(t.path)));
      fs.readdirSync(dir).forEach((name) => {
        if (known.has(name)) return;
        const full = path.join(dir, name);
        try {
          // Un envoi en cours écrit un « .part » : on ne le touche qu'après une heure.
          if (now - fs.statSync(full).mtimeMs > 60 * 60 * 1000) removeFile(full);
        } catch (error) { /* fichier déjà parti */ }
      });
    } catch (error) { /* dossier absent */ }
  }

  function stats() {
    return { files: transfers.size, bytes: reservedBytes(), pendingOffers: offers.size, maxBytes, ttlMs };
  }

  return { dir, maxBytes, ttlMs, ensureDir, wipeDir, offer, cancelOffer, receive, get, remove, removeRoom, sweep, stats, publicView };
}

module.exports = { createTransferManager, sanitizeFileName };
