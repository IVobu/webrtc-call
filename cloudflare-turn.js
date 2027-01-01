"use strict";

// TURN gratuit de secours (Cloudflare Realtime : 1 000 Go/mois offerts).
// Le navigateur essaie TOUJOURS la connexion directe d'abord ; le relais TURN n'est utilisé que si elle est
// impossible (UDP bloqué, VPN, pare-feu...). Les identifiants sont générés ici, côté serveur, et expirent seuls :
// le jeton d'API ne part jamais vers les navigateurs.
//
// Configuration (au choix) :
//   - fichier cloudflare-turn.json à la racine : { "keyId": "...", "apiToken": "..." }
//   - variables d'environnement CF_TURN_KEY_ID et CF_TURN_API_TOKEN

const fs = require("fs");

const ENDPOINT = "https://rtc.live.cloudflare.com/v1/turn/keys";

function loadConfig(dir, env = process.env) {
  let fromFile = {};
  try {
    fromFile = JSON.parse(fs.readFileSync(require("path").join(dir, "cloudflare-turn.json"), "utf8"));
  } catch (error) { /* pas de fichier : on regarde l'environnement */ }
  const keyId = String(env.CF_TURN_KEY_ID || fromFile.keyId || "").trim();
  const apiToken = String(env.CF_TURN_API_TOKEN || fromFile.apiToken || "").trim();
  return keyId && apiToken ? { keyId, apiToken } : null;
}

// L'API renvoie { iceServers: [...] } (ou, selon la version, un seul objet) : on normalise en tableau.
// Le port 53 est retiré : Chrome le bloque et afficherait une erreur.
function normalizeIceServers(body) {
  const raw = body && body.iceServers;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const servers = [];
  for (const entry of list) {
    if (!entry || !entry.username || !entry.credential) continue; // STUN seul : déjà fourni par ailleurs
    const urls = (Array.isArray(entry.urls) ? entry.urls : [entry.urls])
      .filter((url) => typeof url === "string" && /^turns?:/i.test(url) && !/:53(\?|$)/.test(url));
    if (urls.length) servers.push({ urls, username: String(entry.username), credential: String(entry.credential) });
  }
  return servers;
}

// Filtre les serveurs ICE saisis à la main (turn.json / TURN_SERVERS). Une seule entrée invalide (TURN sans
// identifiant, « urls » vide ou mal écrit) fait lever une exception à `new RTCPeerConnection` dans le navigateur :
// plus aucune connexion, donc plus aucune voix. On retire donc ici ce que le navigateur refuserait, et on dit pourquoi.
function sanitizeIceServers(list, log = console) {
  if (!Array.isArray(list)) return [];
  const servers = [];
  list.forEach((entry, index) => {
    const label = `TURN entrée n°${index + 1}`;
    if (!entry || typeof entry !== "object") { log.error(`${label} ignorée : ce n'est pas un objet.`); return; }
    const rawUrls = entry.urls !== undefined ? entry.urls : entry.url; // « url » (ancien nom) accepté
    const urls = (Array.isArray(rawUrls) ? rawUrls : [rawUrls])
      .map((url) => (typeof url === "string" ? url.trim() : ""))
      .filter((url) => /^(turns?|stuns?):[^\s:/?]+/i.test(url));
    if (!urls.length) { log.error(`${label} ignorée : « urls » absent ou invalide (attendu : "turn:hote:3478").`); return; }
    const needsAuth = urls.some((url) => /^turns?:/i.test(url));
    const username = entry.username === undefined || entry.username === null ? "" : String(entry.username);
    const credential = entry.credential === undefined || entry.credential === null ? "" : String(entry.credential);
    if (needsAuth && (!username || !credential)) {
      log.error(`${label} ignorée : un serveur TURN exige « username » et « credential ».`);
      return;
    }
    servers.push(needsAuth ? { urls, username, credential } : { urls });
  });
  return servers;
}

// Lanceur « (avec TURN) » (USE_TURN=1) : on force le relais, pour que tout l'appel passe par le TURN.
// Seulement s'il y a au moins un vrai serveur TURN : sans lui, forcer le relais ne laisserait aucune connexion possible.
function shouldForceRelay(env, servers) {
  if (!env || env.USE_TURN !== "1" || !Array.isArray(servers)) return false;
  return servers.some((entry) => entry && (Array.isArray(entry.urls) ? entry.urls : [entry.urls])
    .some((url) => typeof url === "string" && /^turns?:/i.test(url)));
}

function createCloudflareTurn({ keyId, apiToken, ttl = 86400, fetchImpl = globalThis.fetch, now = Date.now, endpoint = ENDPOINT, timeoutMs = 4000, log = console } = {}) {
  let cache = null; // { servers, refreshAt, expiresAt }
  let pending = null;

  async function refresh() {
    const response = await fetchImpl(`${endpoint}/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl }),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const servers = normalizeIceServers(await response.json());
    if (!servers.length) throw new Error("réponse sans serveur TURN");
    const t = now();
    cache = { servers, refreshAt: t + (ttl * 1000) / 2, expiresAt: t + ttl * 1000 };
    return servers;
  }

  async function getIceServers() {
    if (!keyId || !apiToken) return [];
    if (cache && now() < cache.refreshAt) return cache.servers;
    if (!pending) pending = refresh().finally(() => { pending = null; });
    try {
      return await pending;
    } catch (error) {
      log.error("TURN Cloudflare indisponible :", error.message);
      return cache && now() < cache.expiresAt ? cache.servers : [];
    }
  }

  return { getIceServers, enabled: Boolean(keyId && apiToken) };
}

module.exports = { createCloudflareTurn, loadConfig, normalizeIceServers, sanitizeIceServers, shouldForceRelay };
