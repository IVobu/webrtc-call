// V35.48 : mise à jour au lancement depuis le dépôt GitHub indiqué dans update.json (dernier commit de la branche principale).
// Sortie lue par le lanceur : « P|pourcentage|texte ». Code de sortie 10 = fichiers mis à jour, 0 = rien à faire.
// Toute erreur (pas d'internet, dépôt introuvable...) laisse lancer la version installée.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

// Accepte « https://github.com/compte/depot(.git) », « git@github.com:compte/depot.git » ou « compte/depot ».
function parseRepo(value) {
  const match = String(value || "").trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\/|^git@github\.com:/i, "")
    .replace(/\/+$/, "").replace(/\.git$/i, "")
    .match(/^([\w.-]+)\/([\w.-]+)$/);
  return match ? match[1] + "/" + match[2] : "";
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) { return null; }
}

const isOlder = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).split(".").map(Number));
  return x[0] !== y[0] ? x[0] < y[0] : x[1] < y[1];
};

// Jamais remplacés : données, réglages (*.json à la racine sauf package*), journaux, dépendances, .git
function isKept(name) {
  return /^(data|node_modules|\.git)(\/|$)/.test(name)
    || (/^[^/]+\.(json|log)$/.test(name) && !/^package(-lock)?\.json$/.test(name));
}

function listFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const name = path.relative(base, full).split(path.sep).join("/");
    if (isKept(name)) continue;
    if (entry.isDirectory()) listFiles(full, base, out);
    else if (entry.isFile()) out.push(name);
  }
  return out;
}

// Copie tout ou rien : en cas d'erreur, les anciens fichiers sont remis.
function install(source, root, backup) {
  const done = [];
  try {
    for (const name of listFiles(source)) {
      const target = path.join(root, name);
      const existed = fs.existsSync(target);
      if (existed) {
        fs.mkdirSync(path.dirname(path.join(backup, name)), { recursive: true });
        fs.copyFileSync(target, path.join(backup, name));
      }
      done.push({ name, existed });
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(source, name), target);
    }
  } catch (error) {
    for (const { name, existed } of done.reverse()) {
      try {
        if (existed) fs.copyFileSync(path.join(backup, name), path.join(root, name));
        else fs.rmSync(path.join(root, name), { force: true });
      } catch (ignored) { /* on restaure le reste */ }
    }
    throw error;
  }
}

function extractZip(zipName, cwd) {
  // Sous Windows, le tar du système lit les zip (celui de Git, parfois premier dans le PATH, non).
  const tar = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
  execFileSync(tar, ["-xf", zipName], { cwd, windowsHide: true });
}

async function run({ root = __dirname, fetcher = globalThis.fetch, extract = extractZip, report = () => {} } = {}) {
  const repo = parseRepo((readJson(path.join(root, "update.json")) || {}).repo);
  if (!repo) return false;
  const api = `https://api.github.com/repos/${repo}`;
  const get = async (url, accept, signal) => {
    const response = await fetcher(url, { headers: { Accept: accept, "User-Agent": "webrtc-call" }, signal });
    if (!response.ok) throw new Error("GitHub : " + response.status);
    return response;
  };

  report(5, "Recherche d'une mise à jour...");
  const sha = (await (await get(`${api}/commits/HEAD`, "application/vnd.github.sha", AbortSignal.timeout(5000))).text()).trim();
  const stateFile = path.join(root, "data", "update-state.json");
  const state = readJson(stateFile);
  const saveState = () => {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify({ repo, sha }) + "\n");
  };
  const known = state && state.repo === repo;
  if (known && state.sha === sha) return false;

  const local = readJson(path.join(root, "package.json")) || {};
  const remote = await (await get(`${api}/contents/package.json?ref=${sha}`, "application/vnd.github.raw+json", AbortSignal.timeout(8000))).json();
  // Jamais de retour en arrière. Première vérification à version égale : on note le commit sans rien retélécharger.
  if (isOlder(remote.version, local.version) || (!known && remote.version === local.version)) { saveState(); return false; }

  report(10, "Téléchargement de la mise à jour...");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wrtc-maj-"));
  try {
    // Abandon seulement si plus rien n'arrive pendant 20 s.
    const abort = new AbortController();
    let timer;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(), 20000); };
    const chunks = [];
    try {
      alive();
      const zip = await get(`${api}/zipball/${sha}`, "application/vnd.github+json", abort.signal);
      const total = Number(zip.headers.get("content-length")) || 0;
      let received = 0;
      for await (const chunk of zip.body) {
        alive();
        chunks.push(chunk);
        received += chunk.length;
        // GitHub ne donne pas toujours la taille : la barre avance alors selon les Mo reçus.
        const part = total ? received / total : 1 - Math.exp(-received / 2e6);
        report(10 + Math.round(75 * Math.min(1, part)), `Téléchargement... ${(received / 1048576).toFixed(1)} Mo`);
      }
    } finally { clearTimeout(timer); }

    report(88, "Installation...");
    fs.writeFileSync(path.join(tmp, "maj.zip"), Buffer.concat(chunks));
    const out = path.join(tmp, "out");
    fs.mkdirSync(out);
    extract(path.join("..", "maj.zip"), out);
    const source = path.join(out, fs.readdirSync(out)[0]);
    install(source, root, path.join(tmp, "avant"));

    const deps = (p) => JSON.stringify((p && p.dependencies) || {});
    saveState();
    // Le lanceur relance alors « npm install ».
    if (deps(local) !== deps(remote)) fs.writeFileSync(path.join(root, "data", "npm-a-refaire"), "");
    report(100, "Mise à jour installée.");
    return true;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

module.exports = { run, parseRepo };

if (require.main === module) {
  run({ report: (pct, text) => console.log(`P|${pct}|${text}`) })
    .then((updated) => { process.exitCode = updated ? 10 : 0; })
    .catch((error) => { console.log("E|Mise à jour ignorée : " + error.message); });
}
