// Mise à jour de l'exe au lancement, depuis la dernière « release » GitHub du dépôt indiqué dans update.json.
// V36.33 : sans update.json, on regarde le dépôt officiel. Mise à jour seulement si la release est plus récente.
// Toute erreur laisse démarrer la version installée.
"use strict";
const { app, BrowserWindow, dialog } = require("electron");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const DEFAULT_REPO = "IVobu/webrtc-call";

const parseRepo = (value) => (String(value || "").trim()
  .replace(/^(https?:\/\/)?(www\.)?github\.com\/|^git@github\.com:/i, "").replace(/\/+$/, "").replace(/\.git$/i, "")
  .match(/^[\w.-]+\/[\w.-]+$/) || [""])[0];

function isNewer(tag, current) {
  const parts = (v) => String(v).replace(/^\D+/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const a = parts(tag), b = parts(current);
  for (let i = 0; i < 3; i += 1) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

async function download(asset, file, progress) {
  const response = await fetch(asset.browser_download_url, { headers: { "User-Agent": "webrtc-call" } });
  if (!response.ok) throw new Error("téléchargement refusé (" + response.status + ")");
  const out = fs.openSync(file, "w"), hash = crypto.createHash("sha256");
  let size = 0;
  try {
    for await (const chunk of response.body) {
      fs.writeSync(out, chunk); hash.update(chunk); size += chunk.length;
      progress(size / asset.size);
    }
  } finally { fs.closeSync(out); }
  // Fichier incomplet ou différent de celui publié : on ne l'installe pas.
  if (size !== asset.size || (asset.digest && asset.digest !== "sha256:" + hash.digest("hex"))) throw new Error("fichier abîmé");
}

// Renvoie true si l'appli doit se fermer pour laisser place à la nouvelle version.
async function update(dirs) {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE; // le fichier .exe d'origine ; ce qui tourne est sa copie extraite dans un dossier temporaire
  if (!app.isPackaged || !exe) return false;
  let repo = "";
  for (const dir of [...dirs, path.dirname(exe)]) {
    try { repo = repo || parseRepo(JSON.parse(fs.readFileSync(path.join(dir, "update.json"), "utf8").replace(/^\uFEFF/, "")).repo); } catch {}
  }
  repo = repo || DEFAULT_REPO;
  let bar, file = exe + ".new";
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { "User-Agent": "webrtc-call" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return false;
    const release = await response.json();
    const asset = release.assets?.find((a) => /^webrtc_call\.exe$/i.test(a.name));
    if (!asset || !isNewer(release.tag_name, app.getVersion())) return false;
    if (dialog.showMessageBoxSync({ message: `La version ${release.tag_name} est disponible. Mettre à jour ?`, buttons: ["Mettre à jour", "Plus tard"], cancelId: 1 }) !== 0) return false;
    bar = new BrowserWindow({ width: 420, height: 90, resizable: false, autoHideMenuBar: true, title: "Mise à jour" });
    await bar.loadURL("data:text/html;charset=utf-8," + encodeURIComponent('<title>Mise à jour</title><progress style="width:100%" max="1"></progress>'));
    let last = -1;
    await download(asset, file, (ratio) => {
      const percent = Math.floor(ratio * 100);
      if (percent === last || bar.isDestroyed()) return;
      last = percent;
      bar.webContents.executeJavaScript(`document.querySelector("progress").value=${percent / 100}`).catch(() => {});
    });
    // Le fichier .exe d'origine n'est pas lui-même en cours d'exécution (seule sa copie
    // temporaire extraite l'est), donc le remplacer est un simple renommage, sans processus externe.
    fs.renameSync(exe, exe + ".old");
    fs.renameSync(file, exe);
    fs.rmSync(exe + ".old", { force: true });
    relaunch(exe);
    return true;
  } catch (error) {
    fs.rmSync(file, { force: true });
    if (bar) dialog.showErrorBox("Mise à jour impossible", error.message);
    return false;
  } finally { if (bar && !bar.isDestroyed()) bar.destroy(); }
}

// V36.34 : relance après mise à jour. On attend la fin de l'ancienne appli (et de son extracteur portable,
// qui vide le dossier temporaire et détient le verrou d'instance unique) avant de démarrer la nouvelle.
function relaunch(exe) {
  const quoted = "'" + exe.replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&") + "'";
  const script = `Wait-Process -Id ${process.pid},${process.ppid} -Timeout 60 -ErrorAction SilentlyContinue; Start-Process -FilePath ${quoted}`;
  require("child_process").spawn("cmd.exe", ["/c", "start", "", "/min", "powershell.exe", "-NoProfile", "-WindowStyle", "Hidden",
    "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { cwd: path.dirname(exe), detached: true, stdio: "ignore", windowsHide: true }).unref();
}

module.exports = { relaunch, update, isNewer, parseRepo, DEFAULT_REPO };
