// Versionnage : toute modification (ajout, suppression, changement de contenu) exige une nouvelle version ET une entrée dans CHANGELOG.md qui cite le fichier.
// Base de comparaison : docs/fichiers.json (état de la dernière version livrée, régénéré par `npm run manifest` à la livraison).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { currentFiles, readManifest, currentVersion, diff } = require("../scripts/manifest.js");

const root = path.join(__dirname, "..");
const version = currentVersion();
assert.match(version, /^\d+\.\d+\.0$/, "package.json : version au format X.Y.0");
const label = "V" + version.split(".").slice(0, 2).join(".");
const asPair = (v) => String(v).replace(/^V/, "").split(".").slice(0, 2).map(Number);
const newer = (a, b) => (a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1]);

const manifest = readManifest();
assert.ok(manifest, "docs/fichiers.json manquant : lance `npm run manifest`");
const files = currentFiles();
const { added, removed, modified } = diff(manifest, files);
const changed = [...added, ...removed, ...modified];

if (manifest.version === version) {
  assert.deepStrictEqual(changed, [], "Fichiers changés sans changer la version (même un changement minime = +0.1) : " + changed.join(", "));
} else {
  assert.ok(newer(asPair(version), asPair(manifest.version)), `La version ${label} doit être supérieure à la dernière livrée (V${asPair(manifest.version).join(".")})`);
  const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
  const start = changelog.indexOf("## " + label);
  assert.ok(start >= 0, "CHANGELOG.md doit contenir une entrée « ## " + label + " »");
  const next = changelog.indexOf("\n## V", start + 1);
  const section = changelog.slice(start, next < 0 ? undefined : next);
  assert.ok(changed.length > 0, "Version incrémentée sans aucun fichier changé");
  for (const [kind, list] of [["Ajouté", added], ["Supprimé", removed], ["Modifié", modified]]) {
    if (list.length) assert.ok(section.includes(kind), `L'entrée ${label} doit avoir une rubrique « ${kind} »`);
    for (const file of list) assert.ok(section.includes(file), `${kind} sans trace dans CHANGELOG.md (${label}) : ${file}`);
  }
}
console.log("versioning.test.js OK (" + label + ", " + changed.length + " fichier(s) changé(s) depuis la dernière livraison)");
