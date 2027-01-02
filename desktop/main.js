"use strict";
const { app, BrowserWindow, session, desktopCapturer, dialog, ipcMain, shell } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { update } = require("./updater");
const res = app.isPackaged ? process.resourcesPath : __dirname;
const PORT = 3000, local = `http://localhost:${PORT}`;
const children = [];
let panel, win, dir, timer, generation = 0, origin = local, forced = null, follow = null, state = { games: [], launchers: [] };

// V36.40 : une deuxième instance ne prépare rien et ne copie aucun fichier ; elle rend la main à la première.
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();
app.on("second-instance", () => { const front = win || panel; front?.restore(); front?.focus(); });

function prepare() {
  const dir = path.join(app.getPath("userData"), "app");
  const first = !fs.existsSync(dir);
  fs.cpSync(path.join(res, "server"), dir, { recursive: true, force: true }); // réglages et data/ ne sont pas dans l'exe
  if (first) {
    const pick = dialog.showMessageBoxSync({ message: "Reprendre les réglages et profils de ton ancien dossier Webrtc ?", buttons: ["Choisir le dossier", "Non"] });
    const from = pick === 0 && dialog.showOpenDialogSync({ properties: ["openDirectory"] })?.[0];
    if (from) for (const name of ["turn.json", "cloudflare-turn.json", "tunnel.json", "giphy.json", "overlay-server.json", "update.json", "data"]) {
      if (fs.existsSync(path.join(from, name))) fs.cpSync(path.join(from, name), path.join(dir, name), { recursive: true });
    }
  }
  return dir;
}

function run(file, args, options, onText) {
  const child = spawn(file, args, { windowsHide: true, ...options });
  children.push(child);
  child.stdout?.on("data", (d) => onText?.(String(d)));
  child.stderr?.on("data", (d) => onText?.(String(d)));
  child.on("error", (error) => dialog.showErrorBox("Webrtc Call", error.message));
  return child;
}

const status = (state, text, link, progress, canLocal) => panel.webContents.send("status", { state, text, link, progress, canLocal });
let goLocal = null;

function stop(text = "Arrêté.") {
  generation += 1; // annule un démarrage en cours
  clearInterval(timer); follow = null;
  win?.destroy();
  children.splice(0).forEach((c) => c.kill());
  if (!panel.isDestroyed()) status("off", text);
}

// Un lien n'est affiché, copiable ou ouvert qu'une fois confirmé joignable : le vérifier
// évite d'envoyer à tes amis, ou de t'ouvrir toi-même, un lien qui ne répond pas encore.
async function verified(url, cancelled, tries = 10) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const response = await fetch(url + "/api/version", { signal: AbortSignal.timeout(4000) });
      if (response.ok) return true;
    } catch {}
    if (cancelled()) return false;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function start(options) {
  const run_ = ++generation;
  const cancelled = () => run_ !== generation;
  fs.writeFileSync(path.join(dir, "panel.json"), JSON.stringify(options));
  status("busy", "Démarrage du serveur…", "", 0.05);
  try { await fetch(local + "/api/version"); return stop("Un serveur tourne déjà sur le port 3000 : ferme-le puis réessaie."); } catch {}
  const has = (n) => fs.existsSync(path.join(dir, n));
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: "1", PORT: String(PORT), USE_TURN: options.turn && (has("turn.json") || has("cloudflare-turn.json")) ? "1" : "0" };
  const log = fs.createWriteStream(path.join(dir, "app.log"), { flags: "a" });
  const note = (text) => log.write(`\n[${new Date().toISOString()}] ${text}\n`);
  // V36.11 : un serveur qui s'arrête tout seul est noté dans app.log puis relancé (5 fois au plus).
  let restarts = 0;
  const serve = () => run(process.execPath, ["server.js"], { cwd: dir, env }, (t) => log.write(t)).on("exit", (code, signal) => {
    if (cancelled()) return;
    note(`serveur arrêté (code ${code}, signal ${signal})`);
    if (++restarts > 5) return stop("Le serveur s'arrête sans cesse. Voir " + path.join(dir, "app.log"));
    setTimeout(() => { if (!cancelled()) serve(); }, 1000);
  });
  note("démarrage");
  serve();
  for (let i = 0; ; i += 1) {
    try { await fetch(local + "/api/version"); break; } catch {}
    if (cancelled()) return;
    if (i > 60) return stop("Le serveur ne démarre pas. Voir " + path.join(dir, "app.log"));
    status("busy", "Démarrage du serveur…", "", 0.05 + Math.min(i / 60, 1) * 0.25);
    await new Promise((r) => setTimeout(r, 500));
  }
  origin = local;
  if (options.public) {
    status("busy", "Création du lien pour tes amis…", "", 0.35);
    let tunnel = {};
    try { tunnel = JSON.parse(fs.readFileSync(path.join(dir, "tunnel.json"), "utf8")); } catch {}
    const fixed = tunnel.cloudflaredToken && /^https:/.test(tunnel.publicUrl || "");
    const args = fixed ? ["tunnel", "--no-autoupdate", "run", "--token", tunnel.cloudflaredToken] : ["tunnel", "--url", local, "--no-autoupdate"];
    // Deux essais. "api.trycloudflare.com" apparaît dans les messages d'erreur : ce n'est jamais notre lien.
    const attempt = () => new Promise((done) => {
      let url = "", output = "";
      const child = run(path.join(res, "cloudflared.exe"), args, {}, (text) => {
        log.write(text);
        output = (output + text).slice(-4000);
        url = url || (fixed ? tunnel.publicUrl.replace(/\/+$/, "") : (output.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/) || [""])[0]);
        if (url && /Registered tunnel connection/.test(output)) finish(url);
      });
      const limit = setTimeout(() => finish(""), 30000);
      function finish(result) { clearTimeout(limit); if (!result) child.kill(); done(result); }
      child.on("exit", (code) => {
        finish("");
        if (cancelled() || origin === local || origin !== url) return;
        note(`lien public coupé (cloudflared, code ${code})`);
        status("on", "Le lien pour tes amis s'est coupé : clique Arrêter puis Démarrer.", "", 1);
      });
    });
    // V36.9 : on patiente tant que le lien ne répond pas ; « Passer en local » ouvre l'appel sans arrêter la vérification.
    let onLocal = false;
    const wait = (text) => status("busy", onLocal ? "En local. Le lien est toujours en cours de vérification…" : text, "", 0.75, !onLocal);
    goLocal = () => { if (cancelled() || onLocal) return; onLocal = true; wait(""); open(options.mode); };
    wait("Préparation du lien…");
    let url = await attempt();
    while (!url && !cancelled()) { await new Promise((r) => setTimeout(r, 2000)); url = await attempt(); }
    if (cancelled()) return;
    if (url) {
      wait("Vérification du lien…");
      if (!(await verified(url, cancelled, Infinity))) return; // faux seulement si on a arrêté
    }
    if (cancelled()) return;
    origin = url || local;
    if (onLocal) return status("on", "En ligne. Envoie ce lien à tes amis (ta fenêtre reste en local) :", origin, 1);
  }
  const shared = origin !== local;
  status("on", shared ? "En ligne. Envoie ce lien à tes amis :" : options.public ? "Lien non joignable (voir app.log) : ce PC seulement." : "En marche, sur ce PC seulement.", shared ? origin : "", 1);
  open(options.mode);
}

async function choose() {
  const sources = await desktopCapturer.getSources({ types: ["window", "screen"], thumbnailSize: { width: 240, height: 135 } });
  return new Promise((done) => {
    const picker = new BrowserWindow({ parent: win, modal: true, width: 820, height: 600, autoHideMenuBar: true, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    const picked = (_e, id, audio) => { done({ source: sources.find((s) => s.id === id), audio }); picker.close(); };
    ipcMain.once("picked", picked);
    picker.on("closed", () => { ipcMain.removeListener("picked", picked); done({}); });
    picker.loadFile(path.join(__dirname, "picker.html")).then(() => picker.webContents.send("sources", sources.map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }))));
  });
}

const js = (code) => win.webContents.executeJavaScript(code, true); // true : vaut un clic
const handle = (source) => source.id.split(":")[1];
let detector = null;

// Le script n'est lancé que pendant un suivi de launcher ; il s'arrête dès que ce n'est plus utile,
// au lieu de tourner en continu en arrière-plan pendant toute la session.
function watchWindows() {
  if (detector) return;
  const script = path.join(__dirname, "windows.ps1").replace("app.asar", "app.asar.unpacked");
  let buffer = "";
  detector = run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Scope", "Process", "-File", script], {}, (text) => {
    const lines = (buffer + text).split("\n"); buffer = lines.pop();
    for (const line of lines) { try { state = JSON.parse(line); } catch {} }
  });
}
function stopWatchingWindows() {
  if (!detector) return;
  children.splice(children.indexOf(detector), 1);
  detector.kill();
  detector = null;
}

// Launcher partagé -> fenêtre du jeu dès qu'elle existe, puis retour au launcher.
let busy = false;
async function tick() {
  if (!follow) return stopWatchingWindows();
  if (busy) return;
  busy = true;
  watchWindows();
  try {
    if (!(await js(`__followAlive(${JSON.stringify(follow.track)})`))) { follow = null; return; }
    const windows = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 0, height: 0 } });
    const game = windows.find((s) => state.games.includes(handle(s)));
    const next = game || windows.find((s) => s.id === follow.base.id) || windows.find((s) => s.name === follow.base.name);
    if (next && next.id !== follow.current) {
      forced = next;
      const track = await js(`__followSwitch(${JSON.stringify(follow.track)})`);
      if (track) Object.assign(follow, { track, current: next.id });
    }
  } catch (error) { console.error(error); } finally { forced = null; busy = false; }
}

// Réglages communs à toutes les ouvertures de l'appel.
const mine = (url) => { try { return new URL(url).origin === new URL(origin).origin; } catch { return false; } };
function setupSession() {
  session.defaultSession.setPermissionRequestHandler((wc, _p, done) => done(mine(wc.getURL())));
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const refuse = () => { try { callback({}); } catch {} };
    if (!mine(request.securityOrigin)) return refuse();
    if (forced) { const video = forced; forced = null; return callback({ video }); }
    const { source, audio } = await choose();
    if (!source) return refuse();
    callback(audio ? { video: source, audio: "loopback" } : { video: source });
    follow = null;
    if (!state.launchers.includes(handle(source))) return;
    setTimeout(async () => {
      const track = await js("__followTrack()");
      if (track) follow = { base: source, current: source.id, track };
    }, 1500);
  });
}

function open(mode) {
  if (mode === "web") return shell.openExternal(origin);
  if (win) return win.focus();
  win = new BrowserWindow({ width: 1400, height: 850, autoHideMenuBar: true, webPreferences: { backgroundThrottling: false } });
  win.on("closed", () => { win = null; follow = null; });
  // La page demande à rester ouverte pendant un appel : sans ceci, la croix ne fait rien.
  win.webContents.on("will-prevent-unload", (event) => {
    if (dialog.showMessageBoxSync(win, { message: "Quitter l'appel ?", buttons: ["Quitter", "Rester"], cancelId: 1 }) === 0) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (mine(url) || url === "about:blank" || !url) return { action: "allow" };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  const inject = fs.readFileSync(path.join(__dirname, "follow.js"), "utf8");
  win.webContents.on("did-finish-load", () => js(inject));
  win.loadURL(origin);
  clearInterval(timer);
  timer = setInterval(tick, 2000);
}

// Options avancées : mêmes fichiers de réglages qu'avant, remplis depuis le lanceur.
const CONFIG = { "update.json": ["repo"], "tunnel.json": ["publicUrl", "cloudflaredToken"], "cloudflare-turn.json": ["keyId", "apiToken"], "giphy.json": ["apiKey"] };
const readText = (name) => { try { return fs.readFileSync(path.join(dir, name), "utf8").replace(/^\uFEFF/, ""); } catch { return ""; } };

function readConfig() {
  const values = { turnJson: readText("turn.json") };
  for (const [file, keys] of Object.entries(CONFIG)) {
    try { const data = JSON.parse(readText(file)); keys.forEach((k) => { values[k] = data[k] || ""; }); } catch {}
  }
  return values;
}

// Champs tous vides : le fichier est retiré. Renvoie un message en cas d'erreur.
function saveConfig(values) {
  if (values.turnJson) { try { JSON.parse(values.turnJson); } catch { return "TURN manuel : ce n'est pas du JSON valide. Rien n'a été enregistré."; } }
  const files = Object.entries(CONFIG).map(([file, keys]) => {
    const filled = keys.filter((k) => values[k]).length;
    return [file, filled ? JSON.stringify(Object.fromEntries(keys.map((k) => [k, values[k] || ""])), null, 2) : "", filled && filled < keys.length];
  });
  if (files.some((f) => f[2])) return "Remplis les deux champs du tunnel et du TURN Cloudflare, ou aucun. Rien n'a été enregistré.";
  for (const [file, text] of [...files, ["turn.json", values.turnJson]]) {
    if (text) fs.writeFileSync(path.join(dir, file), text);
    else fs.rmSync(path.join(dir, file), { force: true });
  }
  return "";
}

async function launch() {
  if (await update([path.join(app.getPath("userData"), "app")])) return app.quit();
  dir = prepare();
  setupSession();
  panel = new BrowserWindow({ width: 460, height: 560, autoHideMenuBar: true, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ipcMain.handle("config-read", () => readConfig());
  ipcMain.handle("config-save", (_e, values) => saveConfig(values));
  ipcMain.on("start", (_e, options) => start(options));
  ipcMain.on("open", (_e, mode) => open(mode));
  ipcMain.on("stop", () => stop());
  ipcMain.on("local", () => goLocal?.());
  // Fermer le lanceur arrête tout (serveur, lien, fenêtre d'appel).
  panel.on("close", () => stop());
  panel.on("closed", () => app.quit());
  await panel.loadFile(path.join(__dirname, "panel.html"));
  try { panel.webContents.send("saved", JSON.parse(fs.readFileSync(path.join(dir, "panel.json"), "utf8"))); } catch {}
}

if (primary) {
  app.whenReady().then(launch); // relance normale ; après une mise à jour, updater.js relance l'exe
  app.on("window-all-closed", () => { if (panel) app.quit(); }); // pas pendant la mise à jour
  app.on("quit", () => children.forEach((c) => c.kill()));
}
