// Fichier très léger des couleurs des participants : data/colors.json = { "pseudo en minuscules": valeur }.
//  - valeur "#rrggbb" (texte)  = couleur DÉFINIE par la personne (jamais modifiée par le serveur) ;
//  - valeur 0-359 (nombre)     = couleur PAR DÉFAUT attribuée automatiquement : seule la teinte est gardée (3 caractères).
// Une personne sans couleur définie en reçoit UNE seule, fixe (pas d'aléatoire), différente de celles de tous les
// pseudos déjà enregistrés (définies ou par défaut), puis elle la garde dans toutes les salles et à chaque connexion.
const fs = require("fs");
const path = require("path");

const MAX_ENTRIES = 500;
const AUTO_SATURATION = 70;
const AUTO_LIGHTNESS = 62;
const MIN_SATURATION = 15; // en dessous, c'est un gris : pas de teinte
const keyOf = (name) => (typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40) : "");
const isHex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const isHue = (value) => Number.isInteger(value) && value >= 0 && value < 360;

function hexToHue(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return null;
  const sat = (d / (1 - Math.abs(2 * l - 1))) * 100;
  if (sat < MIN_SATURATION) return null;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return h;
}

function hueToHex(h, sat = AUTO_SATURATION, l = AUTO_LIGHTNESS) {
  const s = sat / 100;
  const light = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(light, 1 - light);
  const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

const hueDistance = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

function hashOf(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

// Teinte la plus éloignée de toutes celles déjà prises. Aucun hasard : à égalité, le pseudo (haché) départage.
function pickHue(usedHues, seedText) {
  const seed = hashOf(String(seedText || ""));
  if (!usedHues.length) return seed % 360;
  let best = -1;
  let tops = [];
  for (let h = 0; h < 360; h += 1) {
    const score = Math.min(...usedHues.map((u) => hueDistance(h, u)));
    if (score > best) { best = score; tops = [h]; } else if (score === best) tops.push(h);
  }
  return tops[seed % tops.length];
}

function createColorsStore(file) {
  const colors = {};
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (raw && typeof raw === "object") {
      Object.keys(raw).forEach((k) => {
        if (keyOf(k) !== k || !k) return;
        if (isHex(raw[k])) colors[k] = raw[k].toLowerCase();
        else if (isHue(raw[k])) colors[k] = raw[k];
      });
    }
  } catch (error) { /* pas encore de fichier */ }

  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(colors));
      fs.renameSync(tmp, file);
    } catch (error) { console.error("Couleurs : écriture impossible :", error.message); }
  }
  const colorOf = (value) => (isHue(value) ? hueToHex(value) : typeof value === "string" ? value : "");
  const usedHues = (exceptKey) => Object.keys(colors)
    .filter((k) => k !== exceptKey)
    .map((k) => (isHue(colors[k]) ? colors[k] : hexToHue(colors[k])))
    .filter((h) => h !== null);

  return {
    // Couleur DÉFINIE seulement (comportement historique).
    get(name) { const k = keyOf(name); return k && typeof colors[k] === "string" ? colors[k] : ""; },
    // Couleur à utiliser pour ce pseudo : la sienne, sinon une couleur par défaut attribuée UNE fois et enregistrée.
    // Renvoie { color, defined } ; color vaut "" si le pseudo est vide.
    ensure(name) {
      const k = keyOf(name);
      if (!k) return { color: "", defined: false };
      if (colors[k] !== undefined) return { color: colorOf(colors[k]), defined: typeof colors[k] === "string" };
      const hue = pickHue(usedHues(k), k);
      if (Object.keys(colors).length < MAX_ENTRIES) { colors[k] = hue; save(); }
      return { color: hueToHex(hue), defined: false };
    },
    set(name, color) {
      const k = keyOf(name);
      if (!k || !isHex(color)) return false;
      if (colors[k] === undefined && Object.keys(colors).length >= MAX_ENTRIES) return false;
      colors[k] = color.toLowerCase();
      save();
      return true;
    },
  };
}
module.exports = { createColorsStore, keyOf, pickHue, hueToHex, hexToHue };
