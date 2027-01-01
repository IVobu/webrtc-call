// Manifeste des fichiers du projet (chemin + empreinte SHA-256) : sert à vérifier que toute modification est tracée dans CHANGELOG.md.
// Utilisation : `npm run manifest` APRÈS avoir changé la version, complété CHANGELOG.md et lancé `npm test` (il enregistre l'état livré dans docs/fichiers.json).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const MANIFEST = path.join(ROOT, "docs", "fichiers.json");
// Exclus : dépendances, sorties, données et secrets locaux (jamais suivis), et fichiers qui changent à chaque version.
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", "data", "release"]);
const SKIP_FILES = new Set(["turn.json", "cloudflare-turn.json", "tunnel.json", "giphy.json", "overlay-server.json", "launcher-prefs.json", "pc-key.json", "update.json", "docs/fichiers.json"]);
// Suivis pour l'existence mais pas pour le contenu : modifiés à chaque changement de version.
const VERSION_FILES = new Set(["CHANGELOG.md", "package.json", "package-lock.json"]);

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).split(path.sep).join("/");
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(full, out); continue; }
    if (SKIP_FILES.has(rel) || /\.log$/i.test(entry.name)) continue;
    out[rel] = VERSION_FILES.has(rel) ? "version" : crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
  }
  return out;
}
function currentFiles() { return walk(ROOT, {}); }
function readManifest() { try { return JSON.parse(fs.readFileSync(MANIFEST, "utf8")); } catch (error) { return null; } }
function currentVersion() { return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version; }
// Compare l'état courant au dernier état livré : { added, removed, modified }.
function diff(manifest, files) {
  const before = manifest ? manifest.files : {};
  const added = Object.keys(files).filter((f) => !(f in before)).sort();
  const removed = Object.keys(before).filter((f) => !(f in files)).sort();
  const modified = Object.keys(files).filter((f) => f in before && files[f] !== before[f]).sort();
  return { added, removed, modified };
}
module.exports = { currentFiles, readManifest, currentVersion, diff, MANIFEST };

if (require.main === module) {
  const files = currentFiles();
  const version = currentVersion();
  fs.writeFileSync(MANIFEST, JSON.stringify({ version, files }, null, 1) + "\n");
  console.log(`Manifeste enregistré : V${version.split(".").slice(0, 2).join(".")}, ${Object.keys(files).length} fichiers (docs/fichiers.json).`);
}
