// Routage de « signal » (WebRTC) : un message de signalisation n'atteint que le pair visé, et
// seulement s'il est dans la MÊME salle. Exécute le VRAI server.js avec de faux modules (aucune
// dépendance, aucun port). Un identifiant arbitraire est aussi un nom de « room » Socket.io :
// sans contrôle, `to: "salle1"` ou `to: "overlay:salle1"` diffuserait à toute une salle.
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

// --- Faux socket.io -------------------------------------------------------------------------
class FakeIO {
  constructor() {
    this.connectionHandler = null;
    this.roomMembers = new Map(); // nom de room -> Set<FakeSocket>
    this.nextId = 1;
  }
  on(name, handler) {
    if (name === "connection") this.connectionHandler = handler;
  }
  to(room) {
    return { emit: (event, payload) => this.deliver(room, event, payload) };
  }
  deliver(room, event, payload, except = null) {
    (this.roomMembers.get(room) || new Set()).forEach((member) => {
      if (member !== except) member.received.push({ event, payload });
    });
  }
  join(room, socket) {
    if (!this.roomMembers.has(room)) this.roomMembers.set(room, new Set());
    this.roomMembers.get(room).add(socket);
  }
  // Un client qui se connecte : comme Socket.io, il rejoint d'office la room portant son id.
  connect() {
    const io = this;
    const handlers = new Map();
    const socket = {
      id: `sock${io.nextId++}`,
      received: [],
      on(name, handler) { handlers.set(name, handler); },
      join(room) { io.join(room, socket); },
      to(room) { return { emit: (event, payload) => io.deliver(room, event, payload, socket) }; },
      emit(event, payload) { socket.received.push({ event, payload }); },
      // Côté « client » : déclenche un événement et attend l'accusé de réception.
      call(event, payload) {
        return new Promise((resolve) => {
          const handler = handlers.get(event);
          if (!handler) throw new Error(`pas de gestionnaire pour ${event}`);
          handler(payload, resolve);
          // Les gestionnaires sans callback ne répondent pas : on rend la main.
          setImmediate(() => resolve(undefined));
        });
      },
      eventsNamed(name) { return socket.received.filter((item) => item.event === name).map((item) => item.payload); },
    };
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

const fakeHttp = {
  createServer: () => ({ on() {}, listen(_port, callback) { if (callback) callback(); } }),
};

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

// --- Scénario -------------------------------------------------------------------------------
async function joinAs(name, code = "salle1") {
  const socket = fakeIo.connect();
  const response = await socket.call("join-room", { roomCode: code, peerName: name });
  assert.equal(response.success, true, `${name} doit pouvoir rejoindre`);
  return socket;
}

async function run() {
  const alice = await joinAs("Alice");
  const bob = await joinAs("Bob");
  const carol = await joinAs("Carol");
  const outsider = await joinAs("Dave", "autre-salle");
  const watcher = fakeIo.connect();
  assert.equal((await watcher.call("overlay-watch", { roomCode: "salle1" })).success, true);

  // 1. Cas normal : seul le destinataire reçoit, avec l'identifiant de l'émetteur.
  const offer = { type: "offer", sdp: "v=0" };
  await alice.call("signal", { to: bob.id, data: offer });
  assert.deepEqual(bob.eventsNamed("signal"), [{ from: alice.id, data: offer }]);
  assert.equal(carol.eventsNamed("signal").length, 0, "un tiers de la salle ne reçoit rien");
  assert.equal(outsider.eventsNamed("signal").length, 0);
  assert.equal(alice.eventsNamed("signal").length, 0, "pas d'écho vers l'émetteur");

  // 2. Refus silencieux : autre salle, nom de salle, canal overlay, soi-même, inconnu, mauvais types.
  for (const to of [outsider.id, "salle1", "autre-salle", "overlay:salle1", alice.id, "inconnu", 42, null, { $ne: 1 }, ["salle1"]]) {
    await alice.call("signal", { to, data: { leak: true } });
  }
  await alice.call("signal", undefined);
  await alice.call("signal", null);
  for (const [label, socket] of [["Bob", bob], ["Carol", carol], ["Dave", outsider], ["OBS", watcher], ["Alice", alice]]) {
    const leaked = socket.eventsNamed("signal").filter((item) => item.data && item.data.leak);
    assert.equal(leaked.length, 0, `${label} ne doit recevoir aucun signal détourné`);
  }

  // 2b. Charges nulles ou non objets : aucun plantage du serveur, sur tous les gestionnaires à charge.
  for (const event of ["join-room", "overlay-watch", "chat-message", "whisper", "signal"]) {
    for (const bad of [null, 0, "x", true]) await alice.call(event, bad);
  }
  assert.equal((await alice.call("chat-message", { text: "toujours vivant" })).success, true);

  // 3. Hors salle : un socket qui n'a rien rejoint ne peut pas signaler, même vers un vrai pair.
  const loner = fakeIo.connect();
  await loner.call("signal", { to: bob.id, data: { leak: true } });
  assert.equal(bob.eventsNamed("signal").filter((item) => item.data.leak).length, 0);

  // 4. Pair parti : plus de relais vers lui ; ceux qui restent n'en reçoivent pas non plus.
  await bob.call("leave-room");
  const before = bob.eventsNamed("signal").length;
  await alice.call("signal", { to: bob.id, data: { late: true } });
  assert.equal(bob.eventsNamed("signal").length, before, "plus de signal vers un pair parti");
  assert.equal(carol.eventsNamed("signal").length, 0);

  // 5. Le signal légitime continue de passer entre deux pairs restants (dans les deux sens).
  await alice.call("signal", { to: carol.id, data: { ice: 1 } });
  await carol.call("signal", { to: alice.id, data: { ice: 2 } });
  assert.deepEqual(carol.eventsNamed("signal"), [{ from: alice.id, data: { ice: 1 } }]);
  assert.deepEqual(alice.eventsNamed("signal"), [{ from: carol.id, data: { ice: 2 } }]);

  console.log("signal-routing : OK");
}

run().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
