// Session 28 : volume du spectateur conservé, couleurs automatiques éloignées, boutons PiP/Réorganiser au-dessus des partages,
// création de salle jamais muette, sortie d'appel toujours terminée, surveillance du tunnel Cloudflare (1033).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const client = read("public", "client.js");
const css = read("public", "style.css");
const tools = read("public", "share-tools.js");
const launcher = read("launcher", "Launcher.ps1");
const slice = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); assert(i >= 0 && j > i, `marqueur introuvable : ${a}`); return src.slice(i, j); };

// 1. Volume défini par le spectateur : mémorisé à part, réappliqué à chaque rattachement de piste (voix et partage)
assert.match(client, /const userVolumes = new Map\(\)/);
assert.match(client, /userVolumes\.set\(key, applied\)/);
assert.match(client, /userVolumes\.has\(`peer:\$\{peerId\}`\) \? userVolumes\.get\(`peer:\$\{peerId\}`\)/, "voix : volume du spectateur prioritaire");
assert.match(client, /userVolumes\.has\(shareVolumeKey\) \? userVolumes\.get\(shareVolumeKey\)/, "partage : volume du spectateur prioritaire");
assert.doesNotMatch(slice(client, "function attachRemoteShareAudio", "const resumeShareAudio"), /shareAudio\.audio\.volume = 1;\n  const memShareVolume/, "plus de remise à 100 % à chaque rattachement");

// 2. Couleurs automatiques : exécution réelle des fonctions pures
const colorCode = slice(client, "function hexToHsl(hex)", "// Version désaturée") ;
const ctx = { isHexColor: (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v), profileColor: "#ff0000", peerColors: new Map(), Math };
vm.runInNewContext(colorCode + "; this.api = { pickDistinctColor, hueDistance, colorHue, hexToHsl, colorsInUse };", ctx);
const api = ctx.api;
const gap = (c, used) => Math.min(...used.map((u) => api.hueDistance(api.hexToHsl(c)[0], api.hexToHsl(u)[0])));
const used = ["#ff0000", "#00ff00", "#0000ff"];
for (let i = 0; i < 20; i += 1) assert(gap(api.pickDistinctColor(used), used) >= 55, "couleur automatique trop proche d'une existante");
assert(gap(api.pickDistinctColor(["#ff0000"]), ["#ff0000"]) >= 150);
assert.equal(api.pickDistinctColor(used, 12345), api.pickDistinctColor(used, 12345), "couleur de repli stable pour un même participant");
assert.equal(api.colorHue("#808080"), null, "un gris n'a pas de teinte");
assert.match(client, /setProfileColor\(input\.value, true, false\)\)/, "choix manuel : jamais « automatique »");
assert(!client.includes("ensureDistinctOwnColor"), "plus de changement de couleur automatique en cours d'appel");
assert(!client.includes("settleAutoColorForRoom"), "plus de couleur refaite à chaque salle");
assert(!client.includes("randomProfileColor"), "plus de couleur aléatoire");
assert(!/Math\.random/.test(slice(client, "function hexToHsl(hex)", "// Version désaturée")), "aucun hasard dans le choix des couleurs");
assert.match(client, /response\.savedColorDefined/, "couleur par défaut attribuée par le serveur");
assert.match(client, /colorDefined: !profileColorAuto/, "le profil annonce si la couleur est définie");
assert.match(client, /socket\.emit\("save-color"/, "couleur définie envoyée au fichier serveur");
// fichier léger des couleurs (serveur)
const { createColorsStore } = require("../colors-store.js");
const tmp = path.join(require("node:os").tmpdir(), `colors-${Date.now()}`, "colors.json");
let store = createColorsStore(tmp);
assert.equal(store.set("  Nobu ", "#AABBCC"), true);
assert.equal(store.set("x", "rouge"), false, "couleur invalide refusée");
store = createColorsStore(tmp);
assert.equal(store.get("NOBU"), "#aabbcc", "relu depuis le fichier, insensible à la casse");
assert.deepEqual(JSON.parse(fs.readFileSync(tmp, "utf8")), { nobu: "#aabbcc" });
assert.match(read("server.js"), /colorsStore\.ensure\(peerName\)/);
assert.match(read("server.js"), /savedColor: ownColor\.color/);

// Couleur par défaut : attribuée UNE fois par pseudo, fixe, différente de toutes les autres, enregistrée en quelques octets
{
  const file = path.join(require("node:os").tmpdir(), `colors-auto-${Date.now()}`, "colors.json");
  const st = createColorsStore(file);
  const names = Array.from({ length: 12 }, (_, i) => `user${i}`);
  const given = names.map((n) => st.ensure(n));
  assert(given.every((g) => g.defined === false && /^#[0-9a-f]{6}$/.test(g.color)));
  const hues = given.map((g) => Math.round(api.hexToHsl(g.color)[0]));
  for (let i = 0; i < hues.length; i += 1) for (let j = i + 1; j < hues.length; j += 1) assert(api.hueDistance(hues[i], hues[j]) >= 15, "deux utilisateurs ont des couleurs trop proches");
  assert.equal(new Set(given.map((g) => g.color)).size, 12, "couleurs toutes différentes");
  assert.deepEqual(names.map((n) => createColorsStore(file).ensure(n).color), given.map((g) => g.color), "même couleur à chaque connexion (relue du fichier)");
  assert.equal(st.ensure("USER3").color, given[3].color, "insensible à la casse");
  assert.equal(fs.readFileSync(file, "utf8").length < 12 * 14, true, "fichier hyper léger");
  st.set("user0", "#ff0000"); // une couleur choisie remplace celle par défaut
  assert.deepEqual(st.ensure("user0"), { color: "#ff0000", defined: true });
  assert.equal(st.get("user1"), "", "get() ne renvoie que les couleurs définies");
  assert.deepEqual(st.ensure("   "), { color: "", defined: false }, "pseudo vide : rien d'enregistré");
}

// 1b. Stabilisateur du niveau envoyé pour mon partage
assert.match(client, /function createShareLevelStabilizer/);
assert.match(client, /outputAudio = createShareLevelStabilizer\(rawAudioTrack\)/);
assert(tools.includes('"share-level-stabilize"'));

// 3. Boutons au-dessus des partages, réglable
assert.match(css, /\.share-tool-btn, \.share-optimize-btn \{ z-index: 100000; \}/);
assert.match(css, /body\.share-tools-below \.share-tool-btn, body\.share-tools-below \.share-optimize-btn \{ z-index: 1; \}/);
assert.match(tools, /classList\.toggle\("share-tools-below", t\.toolsBelow === true\)/);
assert(tools.includes('id="share-tools-above"'));

// 4. Création de salle : délai de réponse, boutons réactivés, double clic ignoré
assert.match(client, /JOIN_ANSWER_TIMEOUT_MS = 12000/);
assert.match(client, /if \(joinInFlight\) return;/);
assert.match(client, /releaseLocalMicAfterFailedJoin\(\)/);
// 5. Sortie d'appel toujours menée à bout
assert.match(client, /function leaveCall\(\) \{\n  try \{\n    leaveCallCore\(\);/);
assert.match(client, /homeScreen\.classList\.remove\("hidden"\); \} catch \(e\)/);

// 6. Lanceur : surveillance et recréation du tunnel (erreur 1033)
assert.match(launcher, /function Start-TunnelProcess/);
assert.match(launcher, /\$fails -ge 3/);
assert.match(launcher, /NOUVEAU LIEN/);
assert.equal((launcher.match(/\{/g) || []).length, (launcher.match(/\}/g) || []).length, "accolades du lanceur équilibrées");

console.log("session28 : OK");
