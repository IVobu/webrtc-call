// V36.30 : droits du mode JDR, vérifiés par le vrai server.js (faux réseau).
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
  const mj = fakeIo.connect(), bob = fakeIo.connect(), cleo = fakeIo.connect();
  const join = (s, name) => s.call("join-room", { roomCode: "jdr123", peerName: name, clientId: `client-${name}-12345` });
  await join(mj, "Mj"); const rb = await join(bob, "Bob"); await join(cleo, "Cleo");
  const jdr = (s, m) => s.call("jdr", m);
  const last = (s) => { s.received.length = 0; return jdr(s, { t: "sync" }).then(() => s.eventsNamed("jdr").filter((m) => m.t === "state").pop()); };
  await jdr(bob, { t: "on" });
  assert.equal((await last(mj)).on, false, "seul le MJ lance le JDR");
  await jdr(mj, { t: "on" });
  await jdr(bob, { t: "add", name: "Intrus" });
  await jdr(mj, { t: "add", name: "Elfe" });
  let s = await last(mj);
  assert.deepEqual(s.tokens.map((t) => t.name), ["Elfe"]);
  const id = s.tokens[0].id;
  assert.equal((await last(mj)).on && (await jdr(mj, { t: "set", id, owner: rb.peerId })), undefined);
  const pos = async () => (await last(mj)).tokens[0];
  await jdr(cleo, { t: "move", id, x: 0.9, y: 0.9 });
  assert.notEqual((await pos()).x, 0.9, "un autre joueur ne déplace pas");
  await jdr(bob, { t: "move", id, x: 0.3, y: 0.4 });
  assert.equal((await pos()).x, 0.3, "le joueur lié déplace");
  await jdr(mj, { t: "set", id, canMove: false });
  await jdr(bob, { t: "move", id, x: 0.7, y: 0.7 });
  await jdr(bob, { t: "turn", id, angle: 90 });
  assert.equal((await pos()).x, 0.3, "déplacement interdit");
  assert.equal((await pos()).angle, 90, "orientation encore permise");
  await jdr(mj, { t: "set", id, locked: true });
  await jdr(bob, { t: "turn", id, angle: 180 });
  await jdr(bob, { t: "set", id, locked: false });
  assert.equal((await pos()).angle, 90, "verrouillé");
  assert.equal((await pos()).locked, true, "un joueur ne déverrouille pas");
  await jdr(mj, { t: "move", id, x: 0.5, y: 0.5 });
  assert.equal((await pos()).x, 0.5, "le MJ déplace toujours");
  // V36.31 : portée par tour.
  await jdr(mj, { t: "set", id, locked: false, canMove: true, range: 2 });
  await jdr(bob, { t: "move", id, x: 0.9, y: 0.5 });
  assert.ok(Math.abs((await pos()).x - 0.6) < 1e-9, "limité à 2 cases (160 px sur 1600)");
  await jdr(bob, { t: "turns" });
  await jdr(bob, { t: "move", id, x: 0.9, y: 0.5 });
  assert.ok(Math.abs((await pos()).x - 0.6) < 1e-9, "un joueur ne relance pas le tour");
  await jdr(mj, { t: "turns" });
  await jdr(bob, { t: "move", id, x: 0.9, y: 0.5 });
  assert.ok(Math.abs((await pos()).x - 0.7) < 1e-9, "nouveau tour : 2 cases de plus");
  // V36.32 : caché, rideau et scènes appelées : rien ne fuit chez les joueurs.
  const seenBy = async (s) => await last(s);
  await jdr(mj, { t: "add", name: "Dragon", hidden: true });
  assert.deepEqual((await seenBy(bob)).tokens.map((t) => t.name), ["Elfe"], "personnage caché absent chez le joueur");
  const dragon = (await seenBy(mj)).tokens.find((t) => t.name === "Dragon");
  bob.received.length = 0;
  await jdr(mj, { t: "move", id: dragon.id, x: 0.2, y: 0.2 });
  await jdr(bob, { t: "move", id: dragon.id, x: 0.4, y: 0.4 });
  assert.equal(bob.eventsNamed("jdr").length, 0, "aucun message sur un personnage caché");
  await jdr(mj, { t: "curtain", on: true });
  bob.received.length = 0;
  await jdr(mj, { t: "load", bg: { color: "#112233" }, tokens: [{ name: "Orc", x: 0.5, y: 0.5, ownerName: "Bob" }] });
  let view = bob.eventsNamed("jdr").pop();
  assert.equal(view.tokens.length, 0, "rideau : pas de personnages");
  assert.equal(view.bg.color, "", "rideau : pas de fond");
  await jdr(bob, { t: "load", tokens: [] });
  await jdr(bob, { t: "curtain", on: false });
  assert.equal((await seenBy(mj)).curtain, true, "réservé au MJ");
  await jdr(mj, { t: "curtain", on: false });
  view = await seenBy(bob);
  assert.deepEqual(view.tokens.map((t) => t.name), ["Orc"]);
  assert.equal(view.tokens[0].owner, rb.peerId, "joueur retrouvé par son pseudo");
  assert.equal(view.bg.color, "#112233");
  // V36.34 : vision, murs et portes.
  await jdr(mj, { t: "add", name: "Gob", x: 0.8, y: 0.5 });
  const door = { x1: 1040, y1: 0, x2: 1040, y2: 900, door: true };
  await jdr(bob, { t: "walls", walls: [door] });
  assert.equal((await seenBy(mj)).walls.length, 0, "murs réservés au MJ");
  await jdr(mj, { t: "walls", walls: [door] });
  await jdr(mj, { t: "vision", on: true });
  const names = async () => (await seenBy(bob)).tokens.map((t) => t.name).sort();
  assert.deepEqual(await names(), ["Orc"], "porte fermée : Gob invisible");
  bob.received.length = 0;
  await jdr(bob, { t: "move", id: view.tokens[0].id, x: 0.9, y: 0.5 });
  assert.equal(bob.eventsNamed("jdr").pop().token.x, 0.5, "porte fermée infranchissable");
  await jdr(mj, { t: "walls", walls: [{ ...door, open: true }] });
  assert.deepEqual(await names(), ["Gob", "Orc"], "porte ouverte : Gob visible");
  // V36.35 : dés, ping et sons.
  bob.received.length = 0;
  await jdr(mj, { t: "roll", dice: "2d6+3", secret: true });
  assert.equal(bob.eventsNamed("jdr").length, 0, "jet secret du MJ");
  await jdr(bob, { t: "roll", dice: "2d6+3", secret: true });
  const r = mj.eventsNamed("jdr").pop();
  assert.ok(r.t === "roll" && r.total >= 5 && r.total <= 15 && !r.secret);
  bob.received.length = 0;
  await jdr(bob, { t: "sound", data: "data:audio/ogg;base64,AAAA" });
  assert.equal(bob.eventsNamed("jdr").length, 0, "sons réservés au MJ");
  await jdr(mj, { t: "sound", data: "data:audio/ogg;base64,AAAA", loop: true });
  await jdr(bob, { t: "sync" });
  assert.equal(bob.eventsNamed("jdr").pop().loop, true, "ambiance reçue par un arrivant");
  // V36.36 : fiches privées et vidéos.
  const got = (s, type) => s.eventsNamed("jdr").filter((m) => m.t === type).pop();
  await jdr(mj, { t: "add", name: "PNJ", sheet: { items: "clé secrète" } });
  assert.ok(!JSON.stringify(bob.eventsNamed("jdr").slice(-2)).includes("clé secrète"), "fiche d'un autre invisible");
  const [orc] = Object.keys(got(bob, "sheets").sheets);
  await jdr(bob, { t: "sheet", id: orc, sheet: { hp: 7, max: 12, items: "corde" } });
  assert.deepEqual(got(mj, "sheets").sheets[orc].items, [{ name: "corde", qty: 1 }]);
  const pnj = Object.keys(got(mj, "sheets").sheets).find((k) => k !== orc && got(mj, "sheets").sheets[k].items.length);
  await jdr(bob, { t: "give", id: pnj, index: 0, to: orc });
  assert.equal(got(mj, "sheets").sheets[pnj].items.length, 1, "on ne se sert pas chez les autres");
  await jdr(mj, { t: "give", id: pnj, index: 0, to: orc });
  assert.equal(got(bob, "sheets").sheets[orc].items.length, 2);
  await jdr(bob, { t: "init", action: "roll" });
  assert.equal((await last(mj)).order.length, 0, "initiative réservée au MJ");
  await jdr(mj, { t: "init", action: "roll" });
  await jdr(mj, { t: "init", action: "next" });
  const { order } = await last(mj);
  assert.ok(order[0].score >= order[1].score && order[1].current);
  await jdr(bob, { t: "video", slot: "ambience", video: "abcdefghijk" });
  assert.equal(got(bob, "video"), undefined, "vidéos réservées au MJ");
  await jdr(mj, { t: "video", slot: "ambience", video: "abcdefghijk" });
  assert.equal(got(bob, "video").video, "abcdefghijk");
  // V36.38 : YouTube partagé.
  await mj.call("watch", { t: "set", list: "PLabcdefghij", index: 2, time: 5, playing: false });
  await bob.call("watch", { t: "sync" });
  assert.deepEqual(bob.eventsNamed("watch").pop(), { video: "", list: "PLabcdefghij", index: 2, time: 5, playing: false });
  await bob.call("watch", { t: "set", video: "<script>" });
  await bob.call("watch", { t: "stop" });
  assert.equal(mj.eventsNamed("watch").pop().t, "state");
  // V36.39 : liste de lecture.
  global.fetch = async () => { throw new Error("hors ligne"); };
  const items = () => bob.eventsNamed("watch-queue").pop().map((i) => i.video[0]).join("");
  await mj.call("watch", { t: "add", videos: ["aaaaaaaaaaa", "bbbbbbbbbbb", "<script>"] });
  assert.equal(items(), "ab");
  const [first, second] = bob.eventsNamed("watch-queue").pop().map((i) => i.uid);
  await bob.call("watch", { t: "move", uid: second, to: 0 });
  assert.equal(items(), "ba");
  await bob.call("watch", { t: "play", uid: second });
  await bob.call("watch", { t: "ended", video: "bbbbbbbbbbb" });
  await mj.call("watch", { t: "ended", video: "bbbbbbbbbbb" });
  assert.equal(bob.eventsNamed("watch").pop().uid, first, "une seule avance");
  await bob.call("watch", { t: "remove", uid: first });
  assert.equal(items(), "b");
  console.log("v36-30 OK");
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
