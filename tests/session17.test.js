"use strict";
// Session 17 : placement des partages (50 %), réorganisation collée aux bords, plein écran verrouillé,
// sélection/options au survol, renommage par clic sur le nom, barre d'avatars redimensionnable.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const js = fs.readFileSync("public/client.js", "utf8");
const css = fs.readFileSync("public/style.css", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");

function slice(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert(start >= 0, `marqueur introuvable : ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert(end > start, `marqueur introuvable : ${endMarker}`);
  return source.slice(start, end);
}

// 1. Réorganisation : collée aux bords (marge 0), seul l'espace entre partages reste
assert.match(js, /const SHARE_EDGE_GAP = 0;/);
assert.match(js, /const SHARE_TILE_GAP = 0;/);
{
  const code = `const SHARE_EDGE_GAP = 0;\nconst SHARE_TILE_GAP = 0.02;\n${slice(js, "function computeAutoShareLayouts(", "// Un partage déjà placé")}`;
  const context = {};
  vm.runInNewContext(`${code}; this.api = { computeAutoShareLayouts };`, context);
  const one = context.api.computeAutoShareLayouts([{}], { width: 1280 })[0];
  assert.deepEqual([one.x, one.y, one.w, one.h], [0, 0, 1, 1], "un partage seul remplit toute la scène");
  for (const count of [2, 3, 4, 5, 6]) {
    const layouts = context.api.computeAutoShareLayouts(Array.from({ length: count }, () => ({})), { width: 1280 });
    const eps = 1e-9;
    assert(Math.min(...layouts.map((l) => l.x)) < eps, `${count} partages : collés à gauche`);
    assert(Math.min(...layouts.map((l) => l.y)) < eps, `${count} partages : collés en haut`);
    assert(Math.max(...layouts.map((l) => l.x + l.w)) > 1 - eps, `${count} partages : collés à droite`);
    assert(Math.max(...layouts.map((l) => l.y + l.h)) > 1 - eps, `${count} partages : collés en bas`);
    layouts.forEach((l) => assert(l.x >= -eps && l.y >= -eps && l.x + l.w <= 1 + eps && l.y + l.h <= 1 + eps, `${count} partages : dans la scène`));
  }
}

// 2. Nouveau partage : 50 % de la scène, centré s'il est seul, sans jamais toucher aux autres
assert.match(js, /const SHARE_NEW_SCALE = 0\.5;/);
{
  const code = `const SHARE_NEW_SCALE = 0.5;\nconst shareLayouts = new Map();\n${slice(js, "function shareLayoutOverlap(", "function saveShareTileLayout(")}`;
  const tiles = [];
  const context = {
    getShareTiles: () => tiles,
    normalizeShareLayout: (layout) => layout,
  };
  vm.runInNewContext(`${code}; this.api = { findFreeShareLayout, shareLayouts };`, context);
  const make = (key) => ({ dataset: { shareKey: key } });
  const first = make("a");
  tiles.push(first);
  let layout = context.api.findFreeShareLayout(first);
  assert.deepEqual([layout.x, layout.y, layout.w, layout.h], [0.25, 0.25, 0.5, 0.5], "premier partage : 50 %, centré");
  context.api.shareLayouts.set("a", layout);
  const second = make("b");
  tiles.push(second);
  layout = context.api.findFreeShareLayout(second);
  assert.deepEqual([layout.w, layout.h], [0.5, 0.5], "deuxième partage : 50 %");
  assert.deepEqual([layout.x, layout.y], [0, 0], "deuxième partage : premier coin libre");
  assert.equal(JSON.stringify(context.api.shareLayouts.get("a")), JSON.stringify({ x: 0.25, y: 0.25, w: 0.5, h: 0.5, manual: false }), "le premier n'est pas touché");
  context.api.shareLayouts.set("b", layout);
  const third = make("c");
  tiles.push(third);
  layout = context.api.findFreeShareLayout(third);
  assert.deepEqual([layout.x, layout.y], [0.5, 0], "troisième partage : coin suivant");
}
{
  const reflow = slice(js, "function reflowAutoShareTiles() {", "function shareLayoutOverlap(");
  assert.match(reflow, /if \(shareLayouts\.has\(tile\.dataset\.shareKey\)\) return;/, "un partage déjà placé n'est jamais redimensionné automatiquement");
  assert.doesNotMatch(reflow, /computeAutoShareLayouts/, "l'arrivée/départ d'un partage ne réorganise plus les autres");
  const register = slice(js, "function registerShareTile(", "function forgetShareTile(");
  assert.doesNotMatch(register, /reflowAutoShareTiles\(\)/, "un nouveau partage ne réorganise pas les autres");
  assert.match(register, /findFreeShareLayout\(tile\)/);
}
// la bordure « partage seul » ne s'applique que s'il remplit réellement la scène
assert.match(js, /only\.w >= 0\.98 && only\.h >= 0\.98/);

// 3. Les partages distants (class « video-tile share-tile ») restent en position: absolute
assert.match(css, /\.share-stage \.video-tile\.share-tile,\s*\.share-stage \.local-share-tile\s*\{\s*position:\s*absolute;/);

// 4. Plein écran (double-clic) : notification, pas de redimensionnement ni de déplacement
assert.match(js, /const SHARE_MAXIMIZED_MESSAGE = "Plein écran :/);
assert.match(js, /"Plein écran :",/, "le message de plein écran disparaît tout seul");
{
  const maximize = slice(js, "function toggleShareTileMaximized(", "function handleShareTileDoubleClick(");
  assert.match(maximize, /setMediaStatus\(SHARE_MAXIMIZED_MESSAGE\)/);
  const resize = slice(js, "const startResize = (event", "const fromTopLeft");
  assert.match(resize, /classList\.contains\("share-maximized"\)[\s\S]*return;/, "pas de redimensionnement en plein écran");
  const drag = slice(js, "const startDrag = (event)", "const metrics = getShareStageMetrics();");
  assert.match(drag, /classList\.contains\("share-maximized"\)\) return;/, "pas de déplacement en plein écran");
}
assert.match(css, /\.share-tile\.share-maximized \.share-resize-handle,\s*\.local-share-tile\.share-maximized \.share-resize-handle\s*\{\s*display:\s*none;/);

// 5. Sélection : se défait en cliquant ailleurs / Échap ; qualité et fluidité seulement au survol
assert.match(js, /function clearShareSelection\(/);
{
  const pointer = slice(js, "document.addEventListener(\"pointerdown\", (event) => {\n  const target = event.target;", "document.addEventListener(\"keydown\"");
  assert.match(pointer, /clearShareSelection\(insideTile\)/);
  assert.match(slice(js, "document.addEventListener(\"keydown\", (event) => {\n  if (event.key !== \"Escape\") return;\n  clearShareSelection", "function ensureShareTileChrome"), /clearShareSelection\(\);/);
}
{
  // en dehors du média « sans survol » (tactile), « .selected » n'affiche plus les réglages
  const outsideTouch = css.replace(/@media \(hover: none\)\s*\{[^@]*?\}\s*\}/g, "");
  assert.doesNotMatch(outsideTouch, /\.share-tile\.selected \.share-settings\s*[,{]/, "qualité/fluidité : survol seulement");
  assert.match(css, /\.share-tile:hover \.share-settings,\s*\.local-share-tile:hover \.share-settings\s*\{\s*opacity:\s*1;/);
}

// 6. Renommage : clic sur le nom, plus de crayon
assert.match(js, /function makeShareLabelRenamable\(/);
assert.doesNotMatch(js, /createShareRenameButton|share-rename-btn/);
assert.doesNotMatch(css, /share-rename-btn/);
assert.match(css, /\.share-tile:hover \.share-label\.renamable[\s\S]*?pointer-events:\s*auto/);
assert.match(js, /\.share-resize-handle, \.share-label\.renamable"/, "le nom ne déclenche pas un glissement de la tuile");

// 7. Barre d'avatars du bas redimensionnable
assert.match(html, /id="avatar-resizer"[^>]*role="separator"/);
assert.match(js, /avatarPanelHeight: null/);
assert.match(js, /function bindAvatarPanelResizer\(\)/);
assert.match(js, /bindAvatarPanelResizer\(\);\s*updateInviteMode\(\)/);
assert.match(css, /\.call-layout\.avatar-panel-sized \.avatar-panel\s*\{[^}]*height:\s*var\(--avatar-panel-height\)/s);
{
  const clamp = slice(js, "function clampAvatarPanelHeight(", "function applyLayoutPreferences(");
  const code = `const AVATAR_PANEL_MIN_HEIGHT = 72;\nconst AVATAR_PANEL_MIN_STAGE_HEIGHT = 150;\nconst callLayout = { querySelector: () => ({ clientHeight: 800 }) };\n${clamp}`;
  const context = {};
  vm.runInNewContext(`${code}; this.clamp = clampAvatarPanelHeight;`, context);
  assert.equal(context.clamp(null), null, "null = hauteur automatique");
  assert.equal(context.clamp(10), 72, "minimum 72 px");
  assert.equal(context.clamp(5000), 650, "la scène garde au moins 150 px");
  assert.equal(context.clamp(300), 300);
}

console.log("session17 : OK");
