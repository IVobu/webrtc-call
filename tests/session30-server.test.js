// Session 30 : serveur réel avec faux modules : édition de message, ordre des avatars (ordre d'arrivée), liens OBS « follow ».
// (en-tête repris de whisper-routing.test.js)
// Exécute le VRAI server.js, mais avec de faux modules express / socket.io / http : le test ne
// demande aucune dépendance ni aucun port réseau. Il vérifie surtout la confidentialité :
// un murmure n'est vu que par l'émetteur et le destinataire, jamais par un tiers, jamais dans
// l'historique de salle d'un arrivant.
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
  in(room) {
    const io = this;
    return {
      fetchSockets: async () => [...(io.roomMembers.get(room) || new Set())],
      socketsLeave: (other) => { (io.roomMembers.get(room) || new Set()).forEach((member) => { const set = io.roomMembers.get(other); if (set) set.delete(member); }); },
    };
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

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const OBS = "a1b2c3d4e5f60718293a4b5c";

(async () => {
  // 1. Salle à trois : trois participants ordinaires.
  const ame = fakeIo.connect(), bob = fakeIo.connect(), cleo = fakeIo.connect();
  const join = (s, name, extra = {}) => s.call("join-room", { roomCode: "abc123", peerName: name, clientId: `client-${name}-12345`, ...extra });
  const ra = await join(ame, "Amé", { obsId: OBS });
  const rb = await join(bob, "Bob");
  const rc = await join(cleo, "Cléo");
  assert.ok(ra.success && rb.success && rc.success);
  assert.deepEqual(rc.order, [ra.peerId, rb.peerId, rc.peerId], "ordre d'arrivée commun");

  // 2. Édition : seul l'auteur ; l'historique garde le texte modifié.
  await bob.call("chat-message", { text: "salut" });
  const sent = bob.eventsNamed("chat-message")[0];
  assert.ok(sent && sent.id);
  const bad = await cleo.call("chat-edit", { id: sent.id, text: "piraté" });
  assert.equal(bad.success, false);
  const good = await bob.call("chat-edit", { id: sent.id, text: "bonjour" });
  assert.equal(good.success, true);
  assert.deepEqual(cleo.eventsNamed("chat-edited").pop(), { id: sent.id, text: "bonjour" });
  const late = fakeIo.connect();
  const rl = await join(late, "Dan");
  assert.equal(rl.messages.find((m) => m.id === sent.id).text, "bonjour");
  assert.equal((await bob.call("chat-edit", { id: "inconnu", text: "x" })).success, false);

  // 3. Source OBS « follow » : attend, puis suit la personne dans son appel, et attend de nouveau quand elle part.
  const obs = fakeIo.connect();
  const rw = await obs.call("overlay-watch", { follow: "ffffffffffffffffffffffff" });
  assert.equal(rw.waiting, true);
  const rf = await obs.call("overlay-watch", { follow: OBS });
  assert.equal(rf.success, true);
  assert.equal(rf.peers.length >= 3, true, "suit la salle observée");
  assert.equal(typeof rf.selfId, "string");
  // Même identifiant OBS public d'une session à l'autre : c'est la clé OBS qui le détermine, pas le clientId.
  const obs2 = fakeIo.connect();
  await obs2.call("overlay-watch", { follow: "ffffffffffffffffffffffff" }); // un autre en attente
  const ame2 = fakeIo.connect();
  const ra2 = await ame2.call("join-room", { roomCode: "zzz999", peerName: "Amé", clientId: "autre-client-98765", obsId: OBS });
  assert.equal(ra2.overlayId, ra.overlayId, "overlayId stable d'un appel à l'autre");
  // Lien invalide
  const badFollow = await obs.call("overlay-watch", { follow: "../../etc" });
  assert.equal(badFollow.success, false);
  // 4. Une source OBS en attente se raccroche toute seule quand la personne entre dans un appel, puis repasse en attente.
  const KEY2 = "0123456789abcdef0123456789";
  const waiting = fakeIo.connect();
  assert.equal((await waiting.call("overlay-watch", { follow: KEY2, })).waiting, true);
  const eve = fakeIo.connect();
  await eve.call("join-room", { roomCode: "room42", peerName: "Eve", clientId: "client-eve-12345", obsId: KEY2 });
  await tick();
  const synced = waiting.eventsNamed("overlay-sync").pop();
  assert.ok(synced && synced.peers.length === 1 && synced.peers[0].name === "Eve", "la source suit Eve dans room42");
  await eve.call("leave-room");
  await tick();
  assert.ok(waiting.eventsNamed("overlay-waiting").length >= 1, "retour en attente quand Eve quitte");
  console.log("session30 serveur : OK");
})().catch((error) => { console.error(error); process.exit(1); });
