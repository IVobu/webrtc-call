// Construit l'application Windows portable Webrtc_Call.exe.
// L'exe embarque le serveur, cloudflared et un update.json qui le relie au dépôt GitHub
// (IVobu/webrtc-call par défaut) : il vérifie les releases GitHub à chaque lancement.
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const DESKTOP = path.join(ROOT, "desktop");
const SERVER = path.join(DESKTOP, "server");
const RELEASE = path.join(ROOT, "release");
const DEFAULT_REPO = "IVobu/webrtc-call";
const CLOUDFLARED_URL = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe";
const SERVER_FILES = ["server.js", "cloudflare-turn.js", "colors-store.js", "obs-names.js", "transfer.js", "update.js", "package.json", "package-lock.json"];
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// Accepte « https://github.com/compte/depot(.git) », « git@github.com:compte/depot.git » ou « compte/depot ».
function parseRepo(value) {
  const match = String(value || "").trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\/|^git@github\.com:/i, "")
    .replace(/\/+$/, "").replace(/\.git$/i, "")
    .match(/^([\w.-]+)\/([\w.-]+)$/);
  return match ? match[1] + "/" + match[2] : "";
}

function configuredRepo() {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, "update.json"), "utf8").replace(/^\uFEFF/, ""));
    const repo = parseRepo(data.repo);
    if (repo) return repo;
  } catch {}
  return DEFAULT_REPO;
}

function run(command, args, options = {}) {
  console.log(`> ${command} ${args.join(" ")}`);
  execFileSync(command, args, { stdio: "inherit", shell: process.platform === "win32", ...options });
}

async function findCloudflared(destination) {
  const candidates = [
    process.env.CLOUDFLARED_PATH,
    path.join(ROOT, "cloudflared.exe"),
    "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
    "C:\\Program Files\\cloudflared\\cloudflared.exe",
    destination,
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).size > 1024 * 1024) return candidate;
  }
  console.log("Téléchargement de cloudflared...");
  const response = await fetch(CLOUDFLARED_URL, { headers: { "User-Agent": "webrtc-call-build" } });
  if (!response.ok) throw new Error("cloudflared introuvable (" + response.status + ")");
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length < 1024 * 1024) throw new Error("cloudflared téléchargé invalide");
  fs.writeFileSync(destination, data);
  return destination;
}

function prepareServer(repo) {
  fs.rmSync(SERVER, { recursive: true, force: true });
  fs.mkdirSync(SERVER, { recursive: true });
  for (const name of SERVER_FILES) fs.copyFileSync(path.join(ROOT, name), path.join(SERVER, name));
  fs.cpSync(path.join(ROOT, "public"), path.join(SERVER, "public"), { recursive: true });
  // Toujours écrit dans l'exe, même si update.json local est vide : l'exe reste relié au dépôt.
  fs.writeFileSync(path.join(SERVER, "update.json"), JSON.stringify({ repo: "https://github.com/" + repo }) + "\n");
  run(npm, ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: SERVER });
}

function cleanup() {
  fs.rmSync(SERVER, { recursive: true, force: true });
  fs.rmSync(path.join(DESKTOP, "cloudflared.exe"), { force: true });
}

async function main() {
  const repo = configuredRepo();
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  console.log(`Construction de Webrtc_Call.exe V${version.split(".").slice(0, 2).join(".")} — mises à jour : https://github.com/${repo}`);
  let built = false;
  try {
    prepareServer(repo);
    const cloudflared = await findCloudflared(path.join(DESKTOP, "cloudflared.exe"));
    if (path.resolve(cloudflared) !== path.resolve(DESKTOP, "cloudflared.exe")) {
      fs.copyFileSync(cloudflared, path.join(DESKTOP, "cloudflared.exe"));
    }
    if (!fs.existsSync(path.join(DESKTOP, "node_modules", "electron-builder", "package.json"))) {
      run(npm, ["install", "--no-package-lock", "--no-audit", "--no-fund"], { cwd: DESKTOP });
    }
    run(npm, ["run", "build"], { cwd: DESKTOP, env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" } });
    const artifact = path.join(DESKTOP, "dist", "Webrtc_Call.exe");
    if (!fs.existsSync(artifact)) throw new Error("Webrtc_Call.exe introuvable dans desktop/dist");
    fs.mkdirSync(RELEASE, { recursive: true });
    fs.copyFileSync(artifact, path.join(RELEASE, "Webrtc_Call.exe"));
    built = true;
    console.log(`\nWebrtc_Call.exe prêt : ${path.join(RELEASE, "Webrtc_Call.exe")}`);
    console.log(`Dépôt de mise à jour embarqué : https://github.com/${repo}`);
  } finally {
    cleanup();
    if (built) fs.rmSync(path.join(DESKTOP, "dist"), { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("Échec de la construction de l'exe : " + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
