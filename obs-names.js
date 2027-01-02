// V36.21 : une personne garde la même clé OBS d'après son pseudo, même si l'adresse du site ou le navigateur change.
const fs = require("fs");
const path = require("path");

function createObsNames(file) {
  let map = new Map();
  try { map = new Map(Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))); } catch (error) { /* premier lancement */ }
  return function resolve(name, obsId, isTaken) {
    const key = String(name || "").normalize("NFC").trim().toLowerCase();
    if (!key || /^anonyme(\s*\d+)?$/.test(key) || !obsId) return obsId;
    const known = map.get(key);
    // Deux personnes avec le même pseudo en même temps : la seconde garde sa propre clé.
    if (known) return isTaken(known) ? obsId : known;
    map.set(key, obsId);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(Object.fromEntries(map)));
    } catch (error) { console.error("Pseudos OBS non enregistrés :", error.message); }
    return obsId;
  };
}
module.exports = createObsNames;
