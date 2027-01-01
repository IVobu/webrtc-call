// Test d'intégration serveur : reconnexion à une salle (clientId stable).
// Lance server.js sur un port libre et parle le protocole Socket.io brut via `ws`.
const assert = require("assert");
const { spawn } = require("child_process");
const net = require("net");
const WebSocket = require("ws");

// Sursis court pour ne pas ralentir les tests : le serveur accepte de reprendre la
// place d'un client identifié pendant RECONNECT_GRACE_MS avant d'annoncer son départ.
const RECONNECT_GRACE_MS = 400;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connect(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
    const events = [];
    const waiters = [];
    const acks = new Map();
    let ackId = 0;
    const client = {
      events,
      emit(name, payload) {
        const id = ++ackId;
        return new Promise((res) => {
          acks.set(id, res);
          ws.send(`42${id}${JSON.stringify([name, payload])}`);
        });
      },
      waitFor(name, timeout = 3000) {
        const found = events.findIndex((e) => e.name === name);
        if (found !== -1) return Promise.resolve(events.splice(found, 1)[0].payload);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error(`timeout en attendant ${name}`)), timeout);
          waiters.push({ name, res: (p) => { clearTimeout(timer); res(p); } });
        });
      },
      close() { ws.close(); },
    };
    ws.on("message", (raw) => {
      const msg = String(raw);
      if (msg === "2") return ws.send("3"); // ping -> pong
      if (msg.startsWith("0")) return ws.send("40");
      if (msg.startsWith("40")) return resolve(client);
      const ack = msg.match(/^43(\d+)(.*)$/s);
      if (ack) {
        const fn = acks.get(Number(ack[1]));
        if (fn) fn(JSON.parse(ack[2])[0]);
        return;
      }
      if (msg.startsWith("42")) {
        const [name, payload] = JSON.parse(msg.slice(2));
        const waiter = waiters.findIndex((w) => w.name === name);
        if (waiter !== -1) waiters.splice(waiter, 1)[0].res(payload);
        else events.push({ name, payload });
      }
    });
    ws.on("error", reject);
  });
}

// Laisse passer un court délai puis vérifie qu'aucun des événements interdits n'est arrivé.
async function expectNoEvent(client, names, duration = 200) {
  await sleep(duration);
  const unexpected = client.events.filter((event) => names.includes(event.name));
  assert.deepEqual(unexpected, [], `événement(s) inattendu(s) : ${names.join(", ")}`);
}

async function main() {
  const port = await freePort();
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: String(RECONNECT_GRACE_MS) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (d) => String(d).includes("URL") && resolve());
    server.on("exit", (code) => reject(new Error(`serveur arrêté (${code})`)));
    setTimeout(() => reject(new Error("le serveur n'a pas démarré")), 8000);
  });

  const open = [];
  const client = async () => { const c = await connect(port); open.push(c); return c; };
  try {
    // 1. Deux clients dans la même salle.
    const a = await client();
    const b = await client();
    const joinA = await a.emit("join-room", { roomCode: "salle1", peerName: "A", clientId: "client-aaaaaaaa" });
    assert.equal(joinA.success, true);
    const joinB = await b.emit("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
    assert.deepEqual(joinB.otherPeers.map((p) => p.id), [joinA.peerId]);
    await a.waitFor("peer-joined");

    // 2. B « reconnecte » avec un nouveau socket avant que l'ancien n'expire : il reprend
    //    sa place avec le même peerId, sans que A voie un départ ou une arrivée.
    const b2 = await client();
    const rejoinB = await b2.emit("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
    assert.equal(rejoinB.success, true);
    assert.equal(rejoinB.resumed, true, "la reprise doit être signalée au client");
    assert.equal(rejoinB.peerId, joinB.peerId, "le client reprend son identifiant public");
    assert.deepEqual(rejoinB.otherPeers.map((p) => p.id), [joinA.peerId],
      "la salle ne doit contenir ni doublon ni fantôme de B");
    await expectNoEvent(a, ["peer-left", "peer-joined"]);

    // 3. Panne simultanée : les deux se réinscrivent avec le même code pendant le sursis.
    a.close();
    b2.close();
    await sleep(RECONNECT_GRACE_MS / 2);
    const a2 = await client();
    const b3 = await client();
    const ra = await a2.emit("join-room", { roomCode: "salle1", peerName: "A", clientId: "client-aaaaaaaa" });
    assert.equal(ra.resumed, true);
    assert.equal(ra.peerId, joinA.peerId, "A reprend son ancien peerId");
    assert.deepEqual(ra.otherPeers.map((p) => p.id), [joinB.peerId],
      "B, encore en sursis, reste listé pour A");
    const rb = await b3.emit("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
    assert.equal(rb.resumed, true);
    assert.equal(rb.peerId, joinB.peerId, "B reprend son ancien peerId");
    assert.deepEqual(rb.otherPeers.map((p) => p.id), [joinA.peerId],
      "après une panne des deux côtés, ils doivent se retrouver dans la même salle");
    await expectNoEvent(a2, ["peer-left", "peer-joined"], 100);

    // 4. Ré-inscription depuis le même socket (reprise après pairs bloqués) : l'ancienne
    //    entrée est retirée puis remplacée, les autres voient un vrai redémarrage.
    const again = await b3.emit("join-room", { roomCode: "salle1", peerName: "B", clientId: "client-bbbbbbbb" });
    assert.equal(again.success, true);
    assert.equal(again.resumed, false, "une réinscription depuis le même socket repart de zéro");
    assert.deepEqual(again.otherPeers.map((p) => p.id), [joinA.peerId]);
    assert.equal((await a2.waitFor("peer-left")).id, rb.peerId);
    assert.equal((await a2.waitFor("peer-joined")).id, again.peerId);

    // 5. Sans retour avant la fin du sursis, le départ est enfin annoncé.
    const c = await client();
    const d = await client();
    const joinC = await c.emit("join-room", { roomCode: "sursis", peerName: "C", clientId: "client-cccccccc" });
    const joinD = await d.emit("join-room", { roomCode: "sursis", peerName: "D", clientId: "client-dddddddd" });
    assert.deepEqual(joinD.otherPeers.map((p) => p.id), [joinC.peerId]);
    await c.waitFor("peer-joined");
    c.close();
    await expectNoEvent(d, ["peer-left"], RECONNECT_GRACE_MS / 2);
    const left = await d.waitFor("peer-left", RECONNECT_GRACE_MS * 4);
    assert.equal(left.id, joinC.peerId, "le départ est annoncé après le sursis");

    // 6. Un client sans clientId reste accepté (compatibilité).
    const legacy = await client();
    const rl = await legacy.emit("join-room", { roomCode: "salle1", peerName: "Vieux" });
    assert.equal(rl.success, true);
    assert.equal(rl.resumed, false);
    assert.equal(rl.otherPeers.length, 2);

    console.log("Room reconnect tests passed: clientId resume during grace, simultaneous drop and re-join, same-socket re-join, grace expiry, legacy clients.");
  } finally {
    open.forEach((c) => { try { c.close(); } catch {} });
    server.removeAllListeners("exit");
    server.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
