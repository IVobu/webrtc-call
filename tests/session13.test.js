// Session 13 : régression des demandes du 25 octobre 2026 (sans dépendance, sans navigateur).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("public/index.html", "utf8");
const css = fs.readFileSync("public/style.css", "utf8");
const js = fs.readFileSync("public/client.js", "utf8");
const launcher = fs.readFileSync("launcher/Launcher.ps1", "utf8");

function slice(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert(start >= 0, `marqueur introuvable : ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert(end > start, `marqueur de fin introuvable : ${endMarker}`);
  return source.slice(start, end);
}

// 1. Accueil : 5 premiers avatars de la liste des Réglages (session 27, voir session27.test.js)
assert.match(html, /id="home-avatar-preset-grid"[^>]*data-recent-only="true"/);

// 2. Plus de mini-icône dans Réglages > Reactive image
assert.doesNotMatch(slice(html, 'id="settings-avatar-preset-dropdown"', 'id="settings-avatar-preset-grid"'), /preset-dropdown-thumb[^>]*hidden>\s*<span class="preset-dropdown-caret"/);
assert.doesNotMatch(slice(html, 'class="preset-dropdown-toggle"', 'class="preset-dropdown-list"'), /<img/);
assert.doesNotMatch(js, /icon\.className = "avatar-preset-icon"/);

// 3. Paramètres de salle repliés à l'arrivée
assert.doesNotMatch(html, /id="room-settings-section"[^>]*\sopen/);
assert.match(slice(js, "function enterCall()", "async function copyText"), /room-settings-section[\s\S]*\.open = false/);

// 4. Couleur : bloc dans MA ligne de participants, pas de menu dans Réglages, pas pour les autres
assert.doesNotMatch(html, /id="profile-color-input"/);
assert.match(js, /function createProfileColorBlock\(\)/);
{
  const rowCode = slice(js, "function createParticipantRow(", "function ensureLocalParticipantRow()");
  const [remoteBranch, localBranch] = rowCode.split("  } else {\n    // Ma ligne");
  assert(localBranch, "branche locale introuvable");
  assert.doesNotMatch(remoteBranch, /createProfileColorBlock/, "les autres participants n'ont pas de choix de couleur");
  assert.match(localBranch, /createProfileColorBlock\(\)/);
  assert.doesNotMatch(rowCode, /participant-camera-btn|cameraRow/, "plus d'option caméra dans Participants");
}

// 5. Caméra activable dans Réglages : icône à côté de micro/casque + masquage des caméras des autres
assert.match(html, /id="camera-feature-enabled"/);
assert.match(html, /id="rail-cam-btn"[^>]*data-proxy="cam-btn"/);
assert.match(html, /id="rail-mic-btn"[\s\S]*id="rail-deafen-btn"[\s\S]*id="rail-cam-btn"[\s\S]*id="rail-screen-btn"/);
assert.match(js, /let cameraFeatureEnabled = false;/, "fonction caméra désactivée par défaut");
assert.match(js, /function setRemoteCameraHidden\(peerId, hidden\)/);
assert.match(js, /participant-cam-eye/);
assert.match(js, /function isRemoteCameraVisible\(peerId\) \{\s*return Boolean\(cameraFeatureEnabled && remoteCameraStates\.get\(peerId\) && !hiddenRemoteCameras\.has\(peerId\)\);/);
assert.match(js, /const canShow = preferences\.camera\s+&& isRemoteCameraVisible\(peerId\)/);

// 6. Contour : OBS désactivé par défaut (activable), parole à la couleur de chacun dans l'appli
assert.match(css, /\.video-tile\.speaking::after\s*\{[^}]*var\(--peer-color, #00d4ff\)/);
assert.match(js, /applyTileSpeakingColor\(tile, peerColorFor\(peerId\)\)/);
assert.match(js, /applyTileSpeakingColor\(document\.getElementById\("local-tile"\), profileColor\)/);

// 7. Mon retour de partage : plus de « Retour », une résolution + une fluidité, pas de volume « Envoi »
assert.doesNotMatch(js, /Retour (auto|720p|540p|360p|240p|140p|\d+ FPS)/);
assert.doesNotMatch(js, /createShareOutVolumeControl|createShareOutputGain|share-out-volume-control/);
assert.match(js, /localSettings\.append\(createReturnShareControls\(\)\)/);
assert.doesNotMatch(js, /Fluidité du partage \$\{slot \+ 1\}/);

// 8. Plus de « P1 ↑ ↓ » : le nom prend la place
assert.doesNotMatch(js, /priorityValue|priorityControls/);
assert.doesNotMatch(css, /share-priority-controls/);
assert.match(css, /\.local-share-tile \.share-label\s*\{[^}]*bottom: 8px/);

// 9. Partages collés aux bords (marge 0), 2 % d'espace entre deux partages, réorganisation
// qui marche (mon partage compris).
assert.match(js, /const SHARE_EDGE_GAP = 0;/);
assert.match(js, /const SHARE_TILE_GAP = 0;/);
{
  const code = `const SHARE_EDGE_GAP = 0;\nconst SHARE_TILE_GAP = 0.02;\n${slice(js, "function computeAutoShareLayouts(", "function reflowAutoShareTiles()")}`;
  const context = {};
  vm.runInNewContext(`${code}; this.api = { computeAutoShareLayouts };`, context);
  const one = context.api.computeAutoShareLayouts([{}], { width: 1280 })[0];
  assert.equal(one.x, 0);
  assert.equal(one.y, 0);
  assert(Math.abs(one.w - 1) < 1e-9 && Math.abs(one.h - 1) < 1e-9, "un partage seul remplit la scène");
  for (const count of [2, 3, 4, 5, 6]) {
    const layouts = context.api.computeAutoShareLayouts(Array.from({ length: count }, () => ({})), { width: 1280 });
    layouts.forEach((l) => {
      assert(l.x >= -1e-9 && l.y >= -1e-9, `${count} partages : aucun débordement en haut/à gauche`);
      assert(l.x + l.w <= 1 + 1e-9 && l.y + l.h <= 1 + 1e-9, `${count} partages : aucun débordement en bas/à droite`);
    });
  }
}
{
  const code = slice(js, "function optimizeShareLayouts()", "function computeAutoShareLayouts(");
  assert.match(code, /getOrderedShareTiles\(\)/, "la réorganisation prend tous les partages visibles");
  assert.doesNotMatch(code, /getAutoLayoutShareTiles/, "mon partage n'est plus exclu de la réorganisation");
}
assert.match(js, /if \(count === 1\) return \[\{ x: SHARE_EDGE_GAP, y: SHARE_EDGE_GAP, w: 1 - 2 \* SHARE_EDGE_GAP, h: 1 - 2 \* SHARE_EDGE_GAP, manual: false \}\];/);

// 10. Lanceur : fenêtre de progression + lien fixe optionnel
assert.match(launcher, /\$bar = New-Object Windows\.Forms\.ProgressBar/);
assert.match(launcher, /OPÉRATIONNEL/);
assert.match(launcher, /tunnel\.json/);
assert.match(launcher, /run --token/);
assert(fs.readFileSync(".gitignore", "utf8").includes("tunnel.json"), "tunnel.json (contient un jeton) ne doit pas être commité");

console.log("session13 : OK");
