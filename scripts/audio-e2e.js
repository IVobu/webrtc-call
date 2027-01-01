#!/usr/bin/env node
"use strict";

// Test audio de bout en bout : deux onglets Chromium/Edge, faux microphone,
// verification du RTP recu et du signal audible dans les deux sens.
//
// Usage :
//   npm run test:audio
//   npm run test:audio -- https://exemple.trycloudflare.com
//   HEADFUL=1 npm run test:audio -- --verbose
//
// Variables :
//   APP_URL       URL de l'application (sinon 1er argument, sinon localhost:3000)
//   BROWSER_PATH  chemin explicite vers Chrome/Edge/Chromium
//   HEADFUL=1     affiche le navigateur au lieu du mode headless
//   E2E_VERBOSE=1 affiche le rapport complet

const fs = require("fs");
const http = require("http");
const https = require("https");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require("ws");

const DEFAULT_URL = "http://localhost:3000";
const args = process.argv.slice(2);
const verbose = args.includes("--verbose") || process.env.E2E_VERBOSE === "1";
const urlArg = args.find((arg) => !arg.startsWith("--"));
const rawUrl = urlArg || process.env.APP_URL || DEFAULT_URL;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`URL invalide : ${value}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error(`URL invalide (http/https attendu) : ${value}`);
  }
  return parsed.origin;
}

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    process.env.CHROME_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ].filter(Boolean);
  return candidates.find((candidate) => {
    try {
      return fs.existsSync(candidate);
    } catch {
      return false;
    }
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function makeToneWav(file, seconds = 60, frequency = 440) {
  const sampleRate = 48000;
  const samples = sampleRate * seconds;
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    const value = Math.round(Math.sin((2 * Math.PI * frequency * i) / sampleRate) * 0.3 * 32767);
    buffer.writeInt16LE(value, 44 + i * 2);
  }
  fs.writeFileSync(file, buffer);
}

class CDP {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.on("message", (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!message.id || !this.pending.has(message.id)) return;
      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) {
        reject(new Error(`${message.error.message} (${message.error.code})`));
      } else {
        resolve(message.result);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Delai CDP depasse : ${method}`));
        }
      }, 30000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.socket.close();
    } catch {
      // deja ferme
    }
  }
}

class Page {
  constructor(cdp, sessionId, label) {
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.label = label;
  }

  async evaluate(expression, awaitPromise = false) {
    const result = await this.cdp.send(
      "Runtime.evaluate",
      { expression, awaitPromise, returnByValue: true, userGesture: true },
      this.sessionId
    );
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(`${this.label} : ${details.exception?.description || details.text}`);
    }
    return result.result?.value;
  }

  async waitFor(expression, timeoutMs = 30000, description = expression) {
    const start = Date.now();
    let lastValue;
    while (Date.now() - start < timeoutMs) {
      try {
        lastValue = await this.evaluate(expression);
        if (lastValue) return lastValue;
      } catch (error) {
        lastValue = error.message;
      }
      await sleep(200);
    }
    throw new Error(`${this.label} : delai depasse (${description}), dernier etat : ${JSON.stringify(lastValue)}`);
  }
}

const instrumentSource = `(() => {
  const Original = window.RTCPeerConnection;
  if (!Original) return;
  window.__audioTestPcs = [];
  window.__audioTestRemoteTracks = [];
  window.__audioTestLocalTracks = [];
  const Wrapped = function (...args) {
    const pc = new Original(...args);
    window.__audioTestPcs.push(pc);
    pc.addEventListener("track", (event) => window.__audioTestRemoteTracks.push(event.track));
    return pc;
  };
  Wrapped.prototype = Original.prototype;
  Object.setPrototypeOf(Wrapped, Original);
  window.RTCPeerConnection = Wrapped;
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      stream.getTracks().forEach((track) => window.__audioTestLocalTracks.push(track));
      return stream;
    };
  }
})();`;

const statsSnapshotExpression = `(async () => {
  const pcs = window.__audioTestPcs || [];
  const result = { pcs: [], remoteTracks: [], localTracks: [], audioElements: [], participantCount: "" };
  for (const pc of pcs) {
    const stats = await pc.getStats();
    const item = {
      connectionState: pc.connectionState,
      iceConnectionState: pc.iceConnectionState,
      signalingState: pc.signalingState,
      outbound: [],
      inbound: [],
      transports: [],
      mediaSources: []
    };
    stats.forEach((stat) => {
      const codec = stat.codecId ? stats.get(stat.codecId) : null;
      const mimeType = codec?.mimeType || stat.mimeType || "";
      if (stat.type === "outbound-rtp" && stat.kind === "audio") {
        item.outbound.push({
          packetsSent: stat.packetsSent || 0,
          bytesSent: stat.bytesSent || 0,
          mimeType
        });
      } else if (stat.type === "inbound-rtp" && stat.kind === "audio") {
        item.inbound.push({
          packetsReceived: stat.packetsReceived || 0,
          bytesReceived: stat.bytesReceived || 0,
          packetsLost: stat.packetsLost || 0,
          totalAudioEnergy: stat.totalAudioEnergy || 0,
          concealedSamples: stat.concealedSamples || 0,
          totalSamplesReceived: stat.totalSamplesReceived || 0,
          mimeType
        });
      } else if (stat.type === "transport") {
        item.transports.push({ dtlsState: stat.dtlsState, iceState: stat.iceState });
      } else if (stat.type === "media-source" && stat.kind === "audio") {
        item.mediaSources.push({
          audioLevel: stat.audioLevel ?? null,
          totalAudioEnergy: stat.totalAudioEnergy || 0
        });
      }
    });
    result.pcs.push(item);
  }
  result.remoteTracks = (window.__audioTestRemoteTracks || []).map((track) => ({
    kind: track.kind,
    muted: track.muted,
    enabled: track.enabled,
    readyState: track.readyState
  }));
  result.localTracks = (window.__audioTestLocalTracks || []).map((track) => ({
    kind: track.kind,
    label: track.label,
    muted: track.muted,
    enabled: track.enabled,
    readyState: track.readyState
  }));
  result.audioElements = [...document.querySelectorAll("audio")].map((audio) => ({
    paused: audio.paused,
    muted: audio.muted,
    volume: audio.volume,
    hasStream: Boolean(audio.srcObject),
    tracks: audio.srcObject
      ? audio.srcObject.getTracks().map((track) => ({
          kind: track.kind,
          muted: track.muted,
          readyState: track.readyState
        }))
      : []
  }));
  result.participantCount = document.getElementById("participant-count")?.textContent || "";
  return result;
})()`;

const measureAudioExpression = `(async () => {
  const track = (window.__audioTestRemoteTracks || []).find((item) => item.kind === "audio");
  if (!track) return { error: "aucune piste audio distante capturee" };
  const context = new AudioContext();
  const source = context.createMediaStreamSource(new MediaStream([track]));
  const analyser = context.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  await context.resume();
  const buffer = new Float32Array(analyser.fftSize);
  let maxRms = 0;
  let sumRms = 0;
  let samples = 0;
  const start = performance.now();
  while (performance.now() - start < 2000) {
    analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
    const rms = Math.sqrt(sum / buffer.length);
    if (rms > maxRms) maxRms = rms;
    sumRms += rms;
    samples++;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const state = context.state;
  source.disconnect();
  analyser.disconnect();
  await context.close();
  return {
    maxRms: Number(maxRms.toFixed(5)),
    avgRms: Number((sumRms / Math.max(1, samples)).toFixed(5)),
    samples,
    contextState: state,
    track: { muted: track.muted, readyState: track.readyState, enabled: track.enabled }
  };
})()`;

function summarize(snapshot) {
  const pcs = snapshot.pcs || [];
  const outbound = pcs.flatMap((pc) => pc.outbound);
  const inbound = pcs.flatMap((pc) => pc.inbound);
  return {
    connected: pcs.some((pc) => pc.connectionState === "connected"),
    transports: pcs.flatMap((pc) => pc.transports),
    participantCount: snapshot.participantCount || "",
    outbound: {
      packetsSent: outbound.reduce((sum, item) => sum + item.packetsSent, 0),
      bytesSent: outbound.reduce((sum, item) => sum + item.bytesSent, 0),
      mimeTypes: [...new Set(outbound.map((item) => item.mimeType).filter(Boolean))],
    },
    inbound: {
      packetsReceived: inbound.reduce((sum, item) => sum + item.packetsReceived, 0),
      bytesReceived: inbound.reduce((sum, item) => sum + item.bytesReceived, 0),
      packetsLost: inbound.reduce((sum, item) => sum + item.packetsLost, 0),
      totalAudioEnergy: Number(inbound.reduce((sum, item) => sum + item.totalAudioEnergy, 0).toFixed(4)),
      concealedSamples: inbound.reduce((sum, item) => sum + item.concealedSamples, 0),
      totalSamplesReceived: inbound.reduce((sum, item) => sum + item.totalSamplesReceived, 0),
      mimeTypes: [...new Set(inbound.map((item) => item.mimeType).filter(Boolean))],
    },
    remoteTracks: snapshot.remoteTracks || [],
    localTracks: snapshot.localTracks || [],
    audioElements: snapshot.audioElements || [],
    mediaSources: pcs.flatMap((pc) => pc.mediaSources),
  };
}

function delta(before, after) {
  return {
    packetsSent: after.outbound.packetsSent - before.outbound.packetsSent,
    bytesSent: after.outbound.bytesSent - before.outbound.bytesSent,
    packetsReceived: after.inbound.packetsReceived - before.inbound.packetsReceived,
    bytesReceived: after.inbound.bytesReceived - before.inbound.bytesReceived,
    packetsLost: after.inbound.packetsLost - before.inbound.packetsLost,
    audioEnergyIn: Number((after.inbound.totalAudioEnergy - before.inbound.totalAudioEnergy).toFixed(4)),
  };
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function requestJson(target, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const url = new URL(target);
    const requestModule = url.protocol === "https:" ? https : http;
    const request = requestModule.get(
      url,
      { headers: { "Cache-Control": "no-cache", Connection: "close" } },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => {
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(`HTTP ${response.statusCode || "inconnu"}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error("Reponse JSON invalide"));
          }
        });
      }
    );
    request.on("error", reject);
    request.setTimeout(timeoutMs, () => request.destroy(new Error("Delai depasse")));
  });
}

async function waitForJson(url, timeoutMs = 20000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeoutMs) {
    try {
      return await requestJson(url);
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw lastError || new Error(`Aucune reponse sur ${url}`);
}

async function openPage(cdp, url, label) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const page = new Page(cdp, sessionId, label);
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: instrumentSource }, sessionId);
  await cdp.send("Page.navigate", { url }, sessionId);
  await page.waitFor("document.readyState === 'complete'", 30000, "chargement de la page");
  return page;
}

function stopBrowser(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGKILL");
    }
  } catch {
    // processus deja termine
  }
}

async function main() {
  const baseUrl = normalizeUrl(rawUrl);
  const browserPath = findBrowser();
  if (!browserPath) {
    throw new Error(
      "Aucun navigateur Chromium/Edge trouve. Installe Edge/Chrome ou definit BROWSER_PATH."
    );
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "webrtc-call-audio-"));
  const profileDir = path.join(workDir, "profile");
  const wavPath = path.join(workDir, "tone-440hz-60s.wav");
  const debugPort = await getFreePort();
  makeToneWav(wavPath);

  console.log("\n  Test audio E2E - WebRTC Call");
  console.log(`  URL       : ${baseUrl}`);
  console.log(`  Navigateur: ${browserPath}`);

  const version = await requestJson(`${baseUrl}/api/version`, 10000).catch((error) => {
    throw new Error(`Serveur injoignable sur ${baseUrl} : ${error.message}`);
  });
  console.log(`  Version   : ${version.branch}@${version.commit}${version.dirty ? " (+ modifications)" : ""}`);

  const browserArgs = [
    ...(process.env.HEADFUL === "1" ? ["--window-size=1280,900"] : ["--headless=new"]),
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-audio-capture=${wavPath}`,
    "--autoplay-policy=no-user-gesture-required",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "about:blank",
  ];

  const browser = spawn(browserPath, browserArgs, {
    stdio: "ignore",
    windowsHide: true,
  });
  let browserExit = null;
  browser.once("exit", (code, signal) => {
    browserExit = { code, signal };
  });

  let cdp;
  try {
    const cdpInfo = await waitForJson(`http://127.0.0.1:${debugPort}/json/version`).catch((error) => {
      const details = browserExit ? ` (navigateur arrete : ${JSON.stringify(browserExit)})` : "";
      throw new Error(`Impossible de joindre le navigateur${details} : ${error.message}`);
    });
    console.log(`  Moteur    : ${cdpInfo.Browser}`);

    const socket = new WebSocket(cdpInfo.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.once("open", resolve);
      socket.once("error", reject);
    });
    cdp = new CDP(socket);

    const tabA = await openPage(cdp, `${baseUrl}/`, "Participant A");
    await tabA.waitFor("document.getElementById('create-btn') !== null");
    await tabA.evaluate(`(() => {
      const input = document.getElementById("name-input");
      input.value = "Test A";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("create-btn").click();
      return true;
    })()`);
    await tabA.waitFor(
      "!document.getElementById('call-screen').classList.contains('hidden') && " +
        "typeof roomCode === 'string' && /^[a-z0-9]{3,10}$/i.test(roomCode)",
      30000,
      "creation de l'appel"
    );
    const roomCode = await tabA.evaluate("roomCode");
    console.log(`  Salle     : ${roomCode}`);

    const tabB = await openPage(cdp, `${baseUrl}/#room=${roomCode}`, "Participant B");
    await tabB.waitFor("document.getElementById('join-btn') !== null");
    await tabB.waitFor(
      `document.getElementById('join-code-input').value === ${JSON.stringify(roomCode)}`,
      30000,
      "lien d'invitation pre-rempli"
    );
    await tabB.evaluate(`(() => {
      const input = document.getElementById("name-input");
      input.value = "Test B";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("join-btn").click();
      return true;
    })()`);
    await tabB.waitFor(
      "!document.getElementById('call-screen').classList.contains('hidden') && " +
        "document.getElementById('participant-count').textContent.includes('2')",
      30000,
      "arrivee de Test B"
    );
    await tabA.waitFor(
      "document.getElementById('participant-count').textContent.includes('2')",
      30000,
      "arrivee de Test B vue par A"
    );
    await tabA.waitFor(
      "(window.__audioTestPcs || []).some((pc) => pc.connectionState === 'connected')",
      30000,
      "connexion WebRTC A"
    );
    await tabB.waitFor(
      "(window.__audioTestPcs || []).some((pc) => pc.connectionState === 'connected')",
      30000,
      "connexion WebRTC B"
    );

    // Chat textuel : message recu chez B, style local chez A, texte echappe
    // et badge de messages non lus quand la section est repliee.
    await tabA.evaluate(`(() => {
      const input = document.getElementById("chat-input");
      input.value = "Bonjour depuis A";
      document.getElementById("chat-form").requestSubmit();
      return true;
    })()`);
    await tabB.waitFor(
      `[...document.querySelectorAll("#chat-log .chat-text")]
        .some((element) => element.textContent === "Bonjour depuis A")`,
      10000,
      "message de chat recu par B"
    );
    await tabA.waitFor(
      "document.getElementById('chat-input').value === ''",
      10000,
      "envoi du chat acquitte"
    );
    const chatOwn = await tabA.evaluate(`(() => {
      const message = [...document.querySelectorAll("#chat-log .chat-message")]
        .find((element) => element.querySelector(".chat-text")?.textContent === "Bonjour depuis A");
      return {
        found: Boolean(message),
        own: Boolean(message && message.classList.contains("own")),
        author: message?.querySelector(".chat-author")?.textContent || "",
      };
    })()`);

    await tabB.evaluate(`(() => {
      document.getElementById("chat-section").open = false;
      return true;
    })()`);
    await sleep(350);
    await tabA.evaluate(`(() => {
      const input = document.getElementById("chat-input");
      input.value = "<b>injection</b>";
      document.getElementById("chat-form").requestSubmit();
      return true;
    })()`);
    await tabB.waitFor(
      `document.getElementById("chat-unread").textContent === "1" &&
        !document.getElementById("chat-unread").classList.contains("hidden")`,
      10000,
      "badge de message non lu"
    );
    const chatEscaped = await tabB.evaluate(`(() => {
      const message = [...document.querySelectorAll("#chat-log .chat-text")]
        .find((element) => element.textContent === "<b>injection</b>");
      return {
        found: Boolean(message),
        injectedElement: Boolean(document.querySelector("#chat-log b")),
      };
    })()`);
    await tabB.evaluate(`(() => {
      document.querySelector("#chat-section > summary").click();
      return true;
    })()`);
    await tabB.waitFor(
      `document.getElementById("chat-section").open &&
        document.getElementById("chat-unread").classList.contains("hidden")`,
      10000,
      "ouverture du chat et remise a zero du badge"
    );
    const chatUnreadState = await tabB.evaluate(`(() => ({
      text: document.getElementById("chat-unread").textContent,
      hidden: document.getElementById("chat-unread").classList.contains("hidden"),
    }))()`);

    await sleep(2500);
    const snapA0 = summarize(await tabA.evaluate(statsSnapshotExpression, true));
    const snapB0 = summarize(await tabB.evaluate(statsSnapshotExpression, true));
    await sleep(2500);
    const snapA1 = summarize(await tabA.evaluate(statsSnapshotExpression, true));
    const snapB1 = summarize(await tabB.evaluate(statsSnapshotExpression, true));
    const measureA = await tabA.evaluate(measureAudioExpression, true);
    const measureB = await tabB.evaluate(measureAudioExpression, true);

    // Coupure puis reactivation du micro de A, mesure cote B.
    await tabA.evaluate("document.getElementById('mic-btn').click(); true");
    await sleep(1500);
    const measureBMuted = await tabB.evaluate(measureAudioExpression, true);
    const micMuted = await tabA.evaluate(`(() => ({
      pressed: document.getElementById("mic-btn").getAttribute("aria-pressed"),
      label: document.getElementById("mic-btn").getAttribute("aria-label"),
      enabled: (window.__audioTestLocalTracks || [])
        .filter((track) => track.kind === "audio")
        .map((track) => track.enabled)
    }))()`);
    await tabA.evaluate("document.getElementById('mic-btn').click(); true");
    await sleep(1500);
    const measureBUnmuted = await tabB.evaluate(measureAudioExpression, true);
    const micUnmuted = await tabA.evaluate(`(() => ({
      pressed: document.getElementById("mic-btn").getAttribute("aria-pressed"),
      label: document.getElementById("mic-btn").getAttribute("aria-label"),
      enabled: (window.__audioTestLocalTracks || [])
        .filter((track) => track.kind === "audio")
        .map((track) => track.enabled)
    }))()`);

    const deltasA = delta(snapA0, snapA1);
    const deltasB = delta(snapB0, snapB1);
    const aToB = deltasB;
    const bToA = deltasA;
    const opus =
      [...snapA1.inbound.mimeTypes, ...snapB1.inbound.mimeTypes].some((mime) => /opus/i.test(mime)) ||
      [...snapA1.outbound.mimeTypes, ...snapB1.outbound.mimeTypes].some((mime) => /opus/i.test(mime));
    const remoteAudioA = snapA1.remoteTracks.some((track) => track.kind === "audio");
    const remoteAudioB = snapB1.remoteTracks.some((track) => track.kind === "audio");

    const checks = {
      deuxParticipants: snapA1.participantCount.includes("2") && snapB1.participantCount.includes("2"),
      p2pConnecte: snapA1.connected && snapB1.connected,
      dtlsConnecte: [...snapA1.transports, ...snapB1.transports].some(
        (transport) => transport.dtlsState === "connected"
      ),
      pisteAudioDistanteA: remoteAudioA,
      pisteAudioDistanteB: remoteAudioB,
      rtpAversB: aToB.packetsReceived > 20 && bToA.packetsSent > 20,
      rtpBversA: bToA.packetsReceived > 20 && aToB.packetsSent > 20,
      energieAudioAversB: aToB.audioEnergyIn > 0 && measureB.maxRms > 0.001,
      energieAudioBversA: bToA.audioEnergyIn > 0 && measureA.maxRms > 0.001,
      codecOpus: opus,
      microCoupeLeSon: micMuted.pressed === "false" && measureBMuted.maxRms < 0.001,
      microReactiveLeSon: micUnmuted.pressed === "true" && measureBUnmuted.maxRms > 0.001,
      chatRecu: chatOwn.found && chatOwn.own && chatOwn.author === "Test A",
      chatEchappeHtml: chatEscaped.found && !chatEscaped.injectedElement,
      chatBadgeNonLu: chatUnreadState.hidden && chatUnreadState.text === "0",
    };

    // Un arrivant tardif doit retrouver l'historique de la salle.
    const tabC = await openPage(cdp, `${baseUrl}/#room=${roomCode}`, "Participant C");
    await tabC.waitFor("document.getElementById('join-btn') !== null");
    await tabC.waitFor(
      `document.getElementById('join-code-input').value === ${JSON.stringify(roomCode)}`,
      30000,
      "lien d'invitation pre-rempli pour C"
    );
    await tabC.evaluate(`(() => {
      const input = document.getElementById("name-input");
      input.value = "Test C";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("join-btn").click();
      return true;
    })()`);
    await tabC.waitFor(
      "!document.getElementById('call-screen').classList.contains('hidden') && " +
        "document.querySelectorAll('#chat-log .chat-message').length >= 2",
      30000,
      "historique du chat pour C"
    );
    const chatHistory = await tabC.evaluate(`(() => ({
      count: document.querySelectorAll("#chat-log .chat-message").length,
      texts: [...document.querySelectorAll("#chat-log .chat-text")].map((element) => element.textContent),
    }))()`);
    checks.chatHistorique =
      chatHistory.count >= 2 &&
      chatHistory.texts.includes("Bonjour depuis A") &&
      chatHistory.texts.includes("<b>injection</b>");
    await tabC.evaluate("document.getElementById('leave-btn').click(); true");

    console.log("\n  Resultats");
    console.log(`   Participants       : ${snapA1.participantCount} / ${snapB1.participantCount}`);
    console.log(`   P2P                : ${snapA1.connected && snapB1.connected ? "connecte" : "non connecte"}`);
    console.log(`   A -> B             : ${aToB.packetsReceived} paquets, ${formatBytes(aToB.bytesReceived)}, ${aToB.packetsLost} perdu, RMS ${measureB.maxRms}`);
    console.log(`   B -> A             : ${bToA.packetsReceived} paquets, ${formatBytes(bToA.bytesReceived)}, ${bToA.packetsLost} perdu, RMS ${measureA.maxRms}`);
    console.log(`   Codec              : ${opus ? "audio/opus" : "inconnu"}`);
    console.log(`   Micro A coupe      : RMS ${measureBMuted.maxRms}`);
    console.log(`   Micro A reactive   : RMS ${measureBUnmuted.maxRms}`);
    console.log(`   Chat               : ${chatOwn.found && chatEscaped.found ? "recu et echappe" : "incomplet"}`);
    console.log(`   Badge non lu       : ${chatUnreadState.text}${chatUnreadState.hidden ? " (masque apres ouverture)" : ""}`);
    console.log(`   Historique tardif  : ${chatHistory.count} message(s)`);

    const failed = Object.entries(checks).filter(([, passed]) => !passed);
    if (verbose) {
      console.log("\n  Rapport detaille");
      console.log(JSON.stringify({ checks, aToB, bToA, measureA, measureB, measureBMuted, measureBUnmuted }, null, 2));
    }

    if (failed.length > 0) {
      console.error(`\n  ECHEC - controles en echec : ${failed.map(([name]) => name).join(", ")}\n`);
      process.exitCode = 1;
      return;
    }

    console.log("\n  OK - audio bidirectionnel confirme (RTP recu et signal audible decode dans les deux sens).");
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(baseUrl)) {
      console.log("  Note : l'URL distante sert a la signalisation; le media reste en P2P direct entre navigateurs.\n");
    } else {
      console.log("");
    }
  } finally {
    if (cdp) cdp.close();
    stopBrowser(browser);
    await sleep(300);
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // profil temporaire encore verrouille : le systeme le nettoiera
    }
  }
}

main().catch((error) => {
  console.error(`\n  ERREUR - ${error.message}\n`);
  if (verbose) console.error(error.stack);
  process.exitCode = 1;
});
