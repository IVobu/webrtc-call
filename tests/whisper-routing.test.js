// J1 : routage des murmures.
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
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

  // 1. Un murmure n'est reçu que par l'émetteur et le destinataire.
  const sent = await alice.call("whisper", { to: bob.id, text: "  psst, Bob  " });
  assert.deepEqual(sent, { success: true });
  const bobWhispers = bob.eventsNamed("whisper");
  const aliceWhispers = alice.eventsNamed("whisper");
  assert.equal(bobWhispers.length, 1, "le destinataire reçoit le murmure");
  assert.equal(aliceWhispers.length, 1, "l'émetteur reçoit sa propre copie");
  assert.equal(carol.eventsNamed("whisper").length, 0, "un tiers de la salle ne voit rien");
  assert.equal(outsider.eventsNamed("whisper").length, 0, "une autre salle ne voit rien");
  assert.equal(carol.eventsNamed("chat-message").length, 0, "pas de fuite via le chat de salle");
  assert.equal(bob.eventsNamed("chat-message").length, 0, "le murmure n'est pas diffusé comme chat");

  // 2. Contenu : texte nettoyé, identités par identifiant de pair (jamais par nom).
  const message = bobWhispers[0];
  assert.equal(message.text, "psst, Bob");
  assert.equal(message.from, alice.id);
  assert.equal(message.to, bob.id);
  assert.equal(message.name, "Alice");
  assert.equal(message.toName, "Bob");
  assert.equal(message.private, true);
  assert.equal(typeof message.id, "string");
  assert.deepEqual(aliceWhispers[0], message, "émetteur et destinataire reçoivent le même message");

  // 3. Aucun murmure dans l'historique de salle d'un arrivant.
  await wait(300); // dépasse la limite de cadence du chat
  assert.deepEqual(await alice.call("chat-message", { text: "bonjour tout le monde" }), { success: true });
  const late = fakeIo.connect();
  const joined = await late.call("join-room", { roomCode: "salle1", peerName: "Eve" });
  assert.equal(joined.success, true);
  const history = joined.messages || [];
  assert(history.some((item) => item.text === "bonjour tout le monde"), "le chat public reste dans l'historique");
  assert(!history.some((item) => item.text === "psst, Bob" || item.private), "aucun murmure dans l'historique");
  assert.equal(JSON.stringify(joined).includes("psst, Bob"), false, "le murmure n'apparaît nulle part dans la réponse de join");

  // 4. Refus : soi-même, inconnu, autre salle, nom de salle ou de canal, vide, types invalides.
  await wait(300);
  assert.match((await alice.call("whisper", { to: alice.id, text: "moi" })).error, /toi-même/);
  await wait(300);
  assert.match((await alice.call("whisper", { to: "inconnu", text: "x" })).error, /plus dans la salle/);
  await wait(300);
  assert.match((await alice.call("whisper", { to: outsider.id, text: "x" })).error, /plus dans la salle/,
    "on ne peut pas murmurer à quelqu'un d'une autre salle");
  await wait(300);
  assert.equal((await alice.call("whisper", { to: "salle1", text: "x" })).success, false,
    "un nom de salle n'est pas un destinataire (sinon ce serait un message à toute la salle)");
  await wait(300);
  assert.equal((await alice.call("whisper", { to: "overlay:salle1", text: "x" })).success, false,
    "un canal overlay n'est pas un destinataire");
  await wait(300);
  assert.match((await alice.call("whisper", { to: bob.id, text: "   " })).error, /vide/);
  assert.equal((await alice.call("whisper", { to: bob.id, text: 42 })).success, false);
  assert.equal((await alice.call("whisper", { to: { $ne: 1 }, text: "x" })).success, false);
  assert.equal((await alice.call("whisper", undefined)).success, false);
  assert.equal(carol.eventsNamed("whisper").length, 0, "aucun refus n'a fuité vers un tiers");
  assert.equal(outsider.eventsNamed("whisper").length, 0);

  // 5. Cadence limitée comme le chat, puis longueur bornée.
  await wait(300);
  assert.equal((await alice.call("whisper", { to: bob.id, text: "un" })).success, true);
  assert.match((await alice.call("whisper", { to: bob.id, text: "deux" })).error, /Trop de messages/);
  await wait(300);
  assert.equal((await alice.call("whisper", { to: bob.id, text: "a".repeat(2000) })).success, true);
  const longest = bob.eventsNamed("whisper").pop();
  assert.equal(longest.text.length, 500, "la longueur est bornée comme pour le chat");

  // 6. Hors salle : refusé. Destinataire parti : refusé, sans fuite vers qui reste.
  const loner = fakeIo.connect();
  assert.match((await loner.call("whisper", { to: bob.id, text: "x" })).error, /pas dans une salle/);
  await wait(300);
  await bob.call("leave-room");
  assert.match((await alice.call("whisper", { to: bob.id, text: "tu es là ?" })).error, /plus dans la salle/);
  assert.equal(carol.eventsNamed("whisper").length, 0);

  console.log("whisper-routing : OK");
}

run().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
