// Session 26 : reprise de place sans coupure visible (sursis de reconnexion), transfert de fichiers temporaire,
// couleurs de repli (contours jamais gris), son de partage rattaché à la relance, avatar prêt avant d'entrer en salle.
// Exécute le VRAI server.js avec de faux modules (aucune dépendance, aucun port) + le VRAI transfer.js sur un port libre.
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");

process.env.RECONNECT_GRACE_MS = "150";

class FakeIO {
  constructor() {
    this.connectionHandler = null;
    this.roomMembers = new Map();
    this.nextId = 1;
    this.sockets = { sockets: new Map() };
  }
  on(name, handler) { if (name === "connection") this.connectionHandler = handler; }
  to(room) { return { emit: (event, payload) => this.deliver(room, event, payload) }; }
  deliver(room, event, payload, except = null) {
    (this.roomMembers.get(room) || new Set()).forEach((member) => {
      if (member !== except) member.received.push({ event, payload });
    });
  }
  join(room, socket) {
    if (!this.roomMembers.has(room)) this.roomMembers.set(room, new Set());
    this.roomMembers.get(room).add(socket);
  }
  connect() {
    const io = this;
    const handlers = new Map();
    const socket = {
      id: `sock${io.nextId++}`,
      received: [],
      conn: { transport: { name: "websocket" } },
      handshake: { headers: {} },
      on(name, handler) { handlers.set(name, handler); },
      join(room) { io.join(room, socket); },
      leave(room) { const set = io.roomMembers.get(room); if (set) set.delete(socket); },
      to(room) { return { emit: (event, payload) => io.deliver(room, event, payload, socket) }; },
      emit(event, payload) { socket.received.push({ event, payload }); },
      disconnect() { socket.drop("server namespace disconnect"); },
      drop(reason) {
        if (socket.dead) return;
        socket.dead = true;
        io.sockets.sockets.delete(socket.id);
        const handler = handlers.get("disconnect");
        if (handler) handler(reason);
        io.roomMembers.forEach((set) => set.delete(socket));
      },
      call(event, payload) {
        return new Promise((resolve) => {
          const handler = handlers.get(event);
          if (!handler) throw new Error(`pas de gestionnaire pour ${event}`);
          handler(payload, resolve);
          setImmediate(() => resolve(undefined));
        });
      },
      eventsNamed(name) { return socket.received.filter((item) => item.event === name).map((item) => item.payload); },
    };
    io.sockets.sockets.set(socket.id, socket);
    io.join(socket.id, socket);
    io.connectionHandler(socket);
    return socket;
  }
}

const fakeIo = new FakeIO();
function fakeExpress() {
  const app = () => {};
  app.use = () => app;
  app.get = () => app;
  app.post = () => app;
  app.set = () => app;
  return app;
}
fakeExpress.static = () => () => {};
const fakeHttp = { createServer: () => ({ on() {}, listen(_port, callback) { if (callback) callback(); } }) };

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "express") return fakeExpress;
  if (request === "socket.io") return { Server: function Server() { return fakeIo; } };
  if (request === "http") return fakeHttp;
  return originalLoad.call(this, request, parent, isMain);
};
const realLog = console.log;
console.log = () => {};
require(path.join(__dirname, "..", "server.js"));
console.log = realLog;
Module._load = originalLoad;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function joinAs(name, clientId, code = "salle1") {
  const socket = fakeIo.connect();
  const response = await socket.call("join-room", { roomCode: code, peerName: name, clientId });
  assert.equal(response.success, true);
  return { socket, response };
}

async function testGrace() {
  const A = await joinAs("A", "client-aaaaaaaa");
  const B = await joinAs("B", "client-bbbbbbbb");
  const bId = B.response.peerId;
  A.socket.received.length = 0;

  // 1. Coupure réseau de B : A ne voit rien pendant le sursis.
  B.socket.drop("transport close");
  await wait(30);
  assert.equal(A.socket.eventsNamed("peer-left").length, 0, "pas de départ visible pendant le sursis");

  // 2. B revient : même identifiant, aucun départ / arrivée, le signal va vers sa nouvelle socket.
  const B2 = fakeIo.connect();
  const back = await B2.call("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
  assert.equal(back.resumed, true);
  assert.equal(back.peerId, bId, "identifiant public conservé");
  assert.deepEqual(back.otherPeers.map((p) => p.id), [A.response.peerId]);
  assert.equal(A.socket.eventsNamed("peer-left").length, 0);
  assert.equal(A.socket.eventsNamed("peer-joined").length, 0, "A ne voit pas B « arriver »");
  await A.socket.call("signal", { to: bId, data: { ice: 1 } });
  assert.deepEqual(B2.eventsNamed("signal"), [{ from: A.response.peerId, data: { ice: 1 } }]);
  await wait(250);
  assert.equal(A.socket.eventsNamed("peer-left").length, 0, "le sursis annulé ne doit pas retirer B plus tard");

  // 3. Ancien socket encore vivant : la reprise ne retire personne.
  const B3 = fakeIo.connect();
  const again = await B3.call("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
  assert.equal(again.resumed, true);
  assert.equal(again.peerId, bId);
  assert.equal(B2.dead, true, "l'ancien socket est coupé");
  assert.equal(A.socket.eventsNamed("peer-left").length, 0, "le départ de l'ancien socket ne retire pas B");

  // 4. Un arrivant PENDANT le sursis appelle B à son retour.
  B3.drop("ping timeout");
  const C = await joinAs("C", "client-cccccccc");
  assert.ok(C.response.otherPeers.some((p) => p.id === bId), "l'arrivant connaît B en sursis");
  C.socket.received.length = 0;
  const B4 = fakeIo.connect();
  await B4.call("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
  assert.deepEqual(C.socket.eventsNamed("peer-joined").map((p) => p.id), [bId], "C est invité à appeler B");
  assert.ok(!A.socket.eventsNamed("peer-joined").some((p) => p.id === bId), "A, déjà connecté à B, n'est pas dérangé (il voit seulement arriver C)");

  // 5. Sursis écoulé : le départ devient visible.
  A.socket.received.length = 0;
  B4.drop("transport close");
  await wait(300);
  assert.deepEqual(A.socket.eventsNamed("peer-left").map((p) => p.id), [bId]);

  // 6. Départ voulu : immédiat, sans sursis.
  A.socket.received.length = 0;
  await C.socket.call("leave-room");
  assert.deepEqual(A.socket.eventsNamed("peer-left").map((p) => p.id), [C.response.peerId]);
}

async function testOfferAndQuotas() {
  const A = await joinAs("Fichier", "client-ffffffff", "salle2");
  const outsider = fakeIo.connect();
  assert.equal((await outsider.call("file-offer", { name: "a.txt", size: 10 })).success, false, "hors salle : refusé");
  const ok = await A.socket.call("file-offer", { name: "rapport.exe", size: 1234, type: "application/x-msdownload" });
  assert.equal(ok.success, true, "tout type de fichier est accepté");
  assert.match(ok.token, /^[a-f0-9]{32}$/);
  assert.equal((await A.socket.call("file-offer", { name: "énorme.iso", size: 5 * 1024 * 1024 * 1024 })).success, false);
  assert.equal((await A.socket.call("file-offer", { name: "", size: 10 })).success, false);
  assert.equal((await A.socket.call("file-offer", { name: "vide", size: 0 })).success, false);
  for (const bad of [null, 0, "x", true]) await A.socket.call("file-offer", bad);
  assert.equal((await A.socket.call("file-delete", { id: "nimportequoi" })).success, false);
}

async function testTransferManager() {
  const { createTransferManager } = require("../transfer.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wrtc-transfer-test-"));
  const expired = [];
  const manager = createTransferManager({ dir, maxBytes: 1024 * 1024, ttlMs: 400, roomQuota: 2 * 1024 * 1024, totalQuota: 3 * 1024 * 1024, onExpire: (record, reason) => expired.push([record.id, reason]) });
  manager.wipeDir();
  const server = http.createServer(async (req, res) => {
    const upload = req.url.match(/^\/up\/(\w+)$/);
    if (upload) {
      const result = await manager.receive(upload[1], req);
      if (!result.ok) { if (!req.destroyed) res.writeHead(result.status).end(JSON.stringify({ error: result.error })); return; }
      res.writeHead(200).end(JSON.stringify(manager.publicView(result.record)));
      return;
    }
    const record = manager.get(req.url.replace("/down/", ""));
    if (!record) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    fs.createReadStream(record.path).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // Envoi d'un fichier binaire quelconque, relu à l'identique.
    const content = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 256));
    const offer = manager.offer("r1", "p1", { name: "../../etc/passwd.bin", size: content.length, text: "salut" });
    assert.equal(offer.ok, true);
    const up = await fetch(`${base}/up/${offer.token}`, { method: "POST", body: content });
    assert.equal(up.status, 200);
    const view = await up.json();
    assert.equal(view.transfer, true);
    assert.ok(!/[\\/]/.test(view.name), "le nom ne peut pas sortir du dossier");
    assert.ok(fs.readdirSync(dir).includes(view.id), "fichier écrit dans le dossier temporaire");
    const down = Buffer.from(await (await fetch(`${base}/down/${view.id}`)).arrayBuffer());
    assert.ok(down.equals(content), "contenu identique");

    // Le jeton ne sert qu'une fois ; un jeton inconnu est refusé.
    assert.equal((await fetch(`${base}/up/${offer.token}`, { method: "POST", body: content })).status, 404);
    assert.equal((await fetch(`${base}/up/deadbeef`, { method: "POST", body: content })).status, 404);

    // Un corps plus gros que la taille annoncée est refusé et ne laisse rien sur le disque.
    const small = manager.offer("r1", "p1", { name: "petit.bin", size: 100 });
    const before = fs.readdirSync(dir).length;
    const big = await fetch(`${base}/up/${small.token}`, { method: "POST", body: Buffer.alloc(5000, 1) }).catch(() => ({ status: 0 }));
    assert.ok([0, 413].includes(big.status));
    await wait(100);
    assert.equal(fs.readdirSync(dir).length, before, "aucun reste d'un envoi refusé");

    // Limites : taille, quotas de salle et de serveur, envois simultanés.
    assert.equal(manager.offer("r1", "p1", { name: "x", size: 2 * 1024 * 1024 }).ok, false);
    const q1 = manager.offer("r2", "p2", { name: "a", size: 1024 * 1024 });
    const q2 = manager.offer("r2", "p3", { name: "b", size: 1024 * 1024 });
    assert.ok(q1.ok && q2.ok);
    assert.equal(manager.offer("r2", "p4", { name: "c", size: 10 }).ok, false, "quota de salle");
    manager.cancelOffer(q1.token); manager.cancelOffer(q2.token);
    for (let i = 0; i < 3; i += 1) assert.equal(manager.offer("r3", "pz", { name: `f${i}`, size: 10 }).ok, true);
    assert.equal(manager.offer("r3", "pz", { name: "f4", size: 10 }).ok, false, "trop d'envois simultanés");
    manager.removeRoom("r3");

    // Expiration : le fichier disparaît du disque et le serveur est prévenu.
    await wait(550);
    assert.equal((await fetch(`${base}/down/${view.id}`)).status, 404, "téléchargement refusé après expiration");
    await wait(100);
    assert.ok(!fs.readdirSync(dir).includes(view.id), "fichier supprimé du disque");
    assert.ok(expired.some(([id, reason]) => id === view.id && reason === "expired"));

    // Fermeture de la salle : tout part. Retrait par l'expéditeur : immédiat.
    const o1 = manager.offer("r4", "pa", { name: "un", size: 3 });
    const o2 = manager.offer("r4", "pb", { name: "deux", size: 3 });
    const r1 = await (await fetch(`${base}/up/${o1.token}`, { method: "POST", body: Buffer.from("abc") })).json();
    const r2 = await (await fetch(`${base}/up/${o2.token}`, { method: "POST", body: Buffer.from("def") })).json();
    assert.equal(manager.remove(r1.id, "removed"), true);
    assert.equal((await fetch(`${base}/down/${r1.id}`)).status, 404);
    manager.removeRoom("r4");
    assert.equal((await fetch(`${base}/down/${r2.id}`)).status, 404);
    await wait(100);
    assert.deepEqual(fs.readdirSync(dir), [], "plus aucun fichier : ce n'est pas un espace de stockage");

    // Au démarrage, le dossier est vidé.
    fs.writeFileSync(path.join(dir, "orphelin"), "x");
    manager.wipeDir();
    assert.deepEqual(fs.readdirSync(dir), []);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function testClientSource() {
  const client = fs.readFileSync(path.join(__dirname, "..", "public", "client.js"), "utf8");
  // Contours jamais gris : repli stable, et un profil sans couleur n'efface pas la couleur connue.
  assert.match(client, /function peerColorFor\(peerId\)/);
  assert.ok(!/applyShareColor\(tile, peerColors\.get\(peerId\)\)/.test(client), "plus de couleur de partage sans repli");
  assert.ok(!/else peerColors\.delete\(from\);/.test(client), "un profil sans couleur n'efface plus la couleur");
  // Son de partage : rattaché à l'annonce « share-started », à la création de la tuile, et revérifié.
  assert.match(client, /function reattachRemoteShareAudio\(peerId, slot\)/);
  assert.ok((client.match(/reattachRemoteShareAudio\(/g) || []).length >= 5);
  // Avatar : on attend le chargement avant d'entrer, et on renvoie le profil dès qu'il est prêt.
  assert.match(client, /await waitForAvatarsLoaded\(\);\s+registerForRoom\(roomCode\)/);
  assert.match(client, /await waitForAvatarsLoaded\(\);\s+registerForRoom\(code\)/);
  assert.match(client, /avatarProfileReady\.then\(\(\) => \{ if \(joinedRoomCode\) sendAvatarProfile\(\); \}\)/);
  // Reprise sans coupure côté client.
  assert.match(client, /response\.resumed === true && response\.peerId === previousLocalPeerId/);
  // Fichiers : transfert temporaire, un message « fichier seul » s'affiche.
  assert.match(client, /function uploadTransferFile\(/);
  assert.match(client, /socket\.on\("file-expired"/);
  assert.match(client, /const hasFile = isValidTransferFile\(message\.file\)/);
  // Chat flottant redimensionnable + picture-in-picture de la zone des partages.
  const tools = fs.readFileSync(path.join(__dirname, "..", "public", "share-tools.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  assert.ok(html.indexOf("client.js") < html.indexOf("share-tools.js"));
  assert.match(tools, /documentPictureInPicture\.requestWindow/);
  assert.match(tools, /requestPictureInPicture\(\)/);
  assert.ok(!/body\.append\(chatPanel\)/.test(tools), "le vrai chat ne quitte plus le rail");
  assert.match(tools, /function syncMirror\(\)/);
  assert.match(tools, /function collectSpeakers\(\)/);
  assert.match(tools, /pip-avatars-mode/);
  assert.match(tools, /rail-chat-off/);
  assert.match(tools, /main-avatars-off/);
  assert.match(tools, /drawSpeakers\(ctx, w, h, scale\)/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "public", "style.css"), "utf8"), /\.chat-overlay-corner/);
  // Aucune API de stockage durable côté serveur : seulement le dossier temporaire.
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(server, /transfers\.removeRoom\(code\)/);
  assert.match(server, /application\/octet-stream/);
  assert.match(server, /X-Content-Type-Options/);
}

(async () => {
  await testGrace();
  await testOfferAndQuotas();
  await testTransferManager();
  testClientSource();
  console.log("session26 : OK");
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
