// Session 33 : une entrée TURN invalide ne doit plus couper l'audio (filtre serveur + repli STUN côté navigateur).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sanitizeIceServers, shouldForceRelay } = require("../cloudflare-turn.js");

const errors = [];
const log = { error: (message) => errors.push(message) };

// Entrée valide : conservée telle quelle.
assert.deepEqual(
  sanitizeIceServers([{ urls: "turn:turn.exemple.com:3478", username: "u", credential: "c" }], log),
  [{ urls: ["turn:turn.exemple.com:3478"], username: "u", credential: "c" }]
);
assert.equal(errors.length, 0);

// TURN sans identifiant, urls vide, ancien nom « url », objet sans urls, valeur non objet.
const result = sanitizeIceServers([
  { urls: "turn:turn.exemple.com:3478" },
  { urls: [] },
  { url: "turn:vieux.exemple.com:3478", username: "u", credential: "c" },
  { username: "u", credential: "c" },
  "turn:texte-brut",
  null,
  { urls: ["turns:turn.exemple.com:443?transport=tcp", "http://pas-un-turn"], username: "u", credential: 123 },
  { urls: "stun:stun.exemple.com:3478" },
], log);
assert.deepEqual(result, [
  { urls: ["turn:vieux.exemple.com:3478"], username: "u", credential: "c" },
  { urls: ["turns:turn.exemple.com:443?transport=tcp"], username: "u", credential: "123" },
  { urls: ["stun:stun.exemple.com:3478"] },
], "seules les entrées que le navigateur accepte sont gardées");
assert.equal(errors.length, 5, "chaque entrée écartée est signalée dans la console du serveur");
assert.deepEqual(sanitizeIceServers({ urls: "turn:x" }, log), [], "pas un tableau : rien");

// Le serveur filtre turn.json / TURN_SERVERS, et le navigateur garde un filet si le constructeur lève.
const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
assert.match(server, /sanitizeIceServers\(parsed\)/);
const client = fs.readFileSync(path.join(__dirname, "..", "public", "client.js"), "utf8");
assert.match(client, /function newRtcPeerConnection\(\)/);
assert.match(client, /const pc = newRtcPeerConnection\(\);/);
assert.doesNotMatch(client, /const pc = new RTCPeerConnection\(RTC_CONFIG\);/);

// Lanceur « (avec TURN) » : relais forcé seulement avec USE_TURN=1 ET au moins un vrai serveur TURN.
const turn = [{ urls: ["turn:free.expressturn.com:3478"], username: "u", credential: "c" }];
const stunOnly = [{ urls: "stun:stun.l.google.com:19302" }];
assert.equal(shouldForceRelay({ USE_TURN: "1" }, turn), true);
assert.equal(shouldForceRelay({}, turn), false, "lanceur « sans TURN » : connexion directe d'abord");
assert.equal(shouldForceRelay({ USE_TURN: "1" }, stunOnly), false, "sans TURN valide, ne jamais forcer le relais");
assert.equal(shouldForceRelay({ USE_TURN: "1" }, []), false);
assert.match(server, /shouldForceRelay\(process\.env, turnServers\)/);
assert.match(server, /iceTransportPolicy: "relay"/);
assert.match(client, /config\.iceTransportPolicy === "relay"/);

// Échec TURN rendu visible : 401 toujours, injoignable seulement quand le relais est forcé, jamais pour un STUN.
const describe = new Function(client.match(/function describeTurnError[\s\S]*?\n\}\n/)[0] + "; return describeTurnError;")();
assert.match(describe({ url: "turn:free.expressturn.com:3478", errorCode: 401 }, false), /identifiants refusés/);
assert.match(describe({ url: "turn:free.expressturn.com:3478?transport=udp", errorCode: 701 }, true), /injoignable/);
assert.equal(describe({ url: "turn:free.expressturn.com:3478", errorCode: 701 }, false), "");
assert.equal(describe({ url: "stun:stun.l.google.com:19302", errorCode: 701 }, true), "");

// Repli automatique si le relais forcé ne donne rien + page de test TURN.
assert.match(client, /function giveUpRelay|const giveUpRelay/);
assert.match(client, /aucun candidat relais obtenu/);
assert.match(client, /pas de connexion après 12 s/);
assert.ok(fs.existsSync(path.join(__dirname, "..", "public", "turn-test.html")), "page /turn-test.html");

console.log("session33.test.js OK");
