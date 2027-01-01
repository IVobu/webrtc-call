// TURN Cloudflare de secours : normalisation, cache, repli en cas d'erreur, jamais de jeton côté navigateur.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createCloudflareTurn, loadConfig, normalizeIceServers } = require("../cloudflare-turn.js");

(async () => {
  const body = { iceServers: [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] },
    { urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turn:turn.cloudflare.com:53?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"], username: "u", credential: "c" },
  ] };
  assert.deepEqual(normalizeIceServers(body), [{ urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"], username: "u", credential: "c" }], "STUN seul et port 53 retirés");
  assert.deepEqual(normalizeIceServers({ iceServers: body.iceServers[1] }).length, 1, "ancien format (objet seul) accepté");
  assert.deepEqual(normalizeIceServers(null), []);

  // Sans configuration : rien, et aucun appel réseau.
  let calls = 0;
  const off = createCloudflareTurn({ fetchImpl: async () => { calls++; } });
  assert.equal(off.enabled, false);
  assert.deepEqual(await off.getIceServers(), []);
  assert.equal(calls, 0);

  // Appel, cache, puis renouvellement à mi-vie.
  let t = 1_000_000;
  let last;
  const turn = createCloudflareTurn({
    keyId: "KEY", apiToken: "SECRET", ttl: 100, now: () => t, log: { error() {} },
    fetchImpl: async (url, opts) => { calls++; last = { url, opts }; return { ok: true, json: async () => body }; },
  });
  const first = await turn.getIceServers();
  assert.equal(first.length, 1);
  assert.match(last.url, /\/turn\/keys\/KEY\/credentials\/generate-ice-servers$/);
  assert.equal(last.opts.headers.Authorization, "Bearer SECRET");
  assert.equal(JSON.parse(last.opts.body).ttl, 100);
  assert.ok(!JSON.stringify(first).includes("SECRET"), "le jeton d'API n'est jamais renvoyé aux navigateurs");
  await turn.getIceServers();
  assert.equal(calls, 1, "cache : pas de nouvel appel");
  t += 60_000; // > moitié du ttl
  await turn.getIceServers();
  assert.equal(calls, 2, "renouvelé à mi-vie");

  // Panne de l'API : on garde les identifiants encore valides, puis plus rien (jamais d'exception).
  const flaky = createCloudflareTurn({
    keyId: "K", apiToken: "T", ttl: 100, now: () => t, log: { error() {} },
    fetchImpl: async () => { if (flaky.down) throw new Error("réseau"); return { ok: true, json: async () => body }; },
  });
  assert.equal((await flaky.getIceServers()).length, 1);
  flaky.down = true;
  t += 60_000;
  assert.equal((await flaky.getIceServers()).length, 1, "panne : identifiants encore valides conservés");
  t += 60_000;
  assert.deepEqual(await flaky.getIceServers(), [], "expirés et API en panne : liste vide, sans exception");

  // Réponse HTTP en erreur : liste vide.
  const bad = createCloudflareTurn({ keyId: "K", apiToken: "T", log: { error() {} }, fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.deepEqual(await bad.getIceServers(), []);

  // Configuration : fichier ou variables d'environnement.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cft-"));
  assert.equal(loadConfig(dir, {}), null);
  fs.writeFileSync(path.join(dir, "cloudflare-turn.json"), JSON.stringify({ keyId: "a", apiToken: "b" }));
  assert.deepEqual(loadConfig(dir, {}), { keyId: "a", apiToken: "b" });
  assert.deepEqual(loadConfig(dir, { CF_TURN_KEY_ID: "x", CF_TURN_API_TOKEN: "y" }), { keyId: "x", apiToken: "y" });

  // Câblage serveur.
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(server, /await cloudflareTurn\.getIceServers\(\)/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8"), /^cloudflare-turn\.json$/m, "le jeton ne doit jamais être commité");
  console.log("cloudflare-turn : OK");
})().catch((e) => { console.error(e); process.exit(1); });
