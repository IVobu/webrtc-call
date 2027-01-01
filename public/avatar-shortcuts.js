(function (global) {
  "use strict";

  // Raccourcis clavier de changement de preset (lot A7).
  // Limite du navigateur : le raccourci ne fonctionne que si l'onglet de l'appel
  // est au premier plan. Un raccourci global (jeu en plein écran) demande l'application de bureau (X1).
  // Les combinaisons utilisent event.code : indépendant de la disposition AZERTY/QWERTY.

  // Toute touche « normale » est acceptée, seule ou en combinaison (Ctrl, Alt, Maj, Méta) :
  // chiffres, lettres, F1-F12, pavé numérique, flèches, ponctuation, Début/Fin/Page, Inser/Suppr…
  // Exclues (jamais une touche principale) : modificateurs, Tab, Échap (annule la capture).
  const MAIN_KEY = new RegExp(
    "^(Digit[0-9]|Key[A-Z]|F([1-9]|1[0-9]|2[0-4])|Numpad([0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter)|" +
    "Arrow(Up|Down|Left|Right)|Space|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|" +
    "Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|IntlBackslash|Semicolon|Quote|Comma|Period|Slash)$"
  );
  // Touches qui ont déjà un rôle sur un bouton ou un champ : refusées seules, acceptées avec un modificateur.
  const NEEDS_MODIFIER = new Set(["Space", "Enter", "Backspace", "Delete"]);
  const BROWSER_RESERVED = new Set([
    "Ctrl+Shift+N", "Ctrl+Shift+T", "Ctrl+Shift+W", "Ctrl+Shift+Q", "Ctrl+Shift+I", "Ctrl+Shift+J",
    "Ctrl+Shift+R", "Ctrl+Shift+Delete", "Ctrl+Alt+Delete",
    "Alt+F4", "Alt+F1", "Alt+F2",
    "F1", "F3", "F5", "F6", "F7", "F10", "F11", "F12",
    "Ctrl+W", "Ctrl+T", "Ctrl+N", "Ctrl+R", "Ctrl+Q", "Ctrl+L", "Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+A",
    "Ctrl+Z", "Ctrl+Y", "Ctrl+S", "Ctrl+P", "Ctrl+F", "Ctrl+D", "Ctrl+U", "Ctrl+H", "Ctrl+J", "Ctrl+K",
    "Ctrl+O", "Ctrl+E", "Ctrl+G", "Ctrl+B", "Ctrl+I",
  ]);

  function keyName(code) {
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return `Num${code.slice(6)}`;
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    return code;
  }

  // Renvoie "Ctrl+Alt+1" ou "" quand l'événement n'est qu'un modificateur / une touche non gérée.
  function comboFromEvent(event) {
    if (!event || !MAIN_KEY.test(String(event.code || ""))) return "";
    const parts = [];
    if (event.ctrlKey) parts.push("Ctrl");
    if (event.altKey) parts.push("Alt");
    if (event.shiftKey) parts.push("Shift");
    if (event.metaKey) parts.push("Meta");
    parts.push(keyName(event.code));
    return parts.join("+");
  }

  function normalize(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const tokens = text.split("+").map((token) => token.trim()).filter(Boolean);
    const mods = new Set();
    let key = "";
    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (lower === "ctrl" || lower === "control") mods.add("Ctrl");
      else if (lower === "alt") mods.add("Alt");
      else if (lower === "shift") mods.add("Shift");
      else if (lower === "meta" || lower === "cmd" || lower === "win") mods.add("Meta");
      else if (!key) key = token.length === 1 ? token.toUpperCase() : token;
      else return "";
    }
    if (!key) return "";
    const ordered = ["Ctrl", "Alt", "Shift", "Meta"].filter((mod) => mods.has(mod));
    return ordered.concat(key).join("+");
  }

  // { ok, reason } : aucun modificateur exigé ; refuse les combinaisons réservées au navigateur.
  function validate(value) {
    const combo = normalize(value);
    if (!combo) return { ok: false, reason: "Combinaison vide ou illisible." };
    const parts = combo.split("+");
    const key = parts[parts.length - 1];
    const mods = new Set(parts.slice(0, -1));
    const keyOk = /^[0-9A-Z]$/.test(key) || MAIN_KEY.test(key) || MAIN_KEY.test(`Numpad${key.replace(/^Num/, "")}`);
    if (!keyOk) return { ok: false, reason: "Touche non prise en charge." };
    if (NEEDS_MODIFIER.has(key) && !mods.size) {
      return { ok: false, reason: "Cette touche seule sert déjà à autre chose : ajoute Ctrl, Alt ou Maj." };
    }
    // T4 : aucun modificateur obligatoire. Une touche seule fonctionne (jamais pendant la saisie
    // dans un champ, voir isTypingTarget) ; seules les combinaisons réservées au navigateur sont refusées.
    if (BROWSER_RESERVED.has(combo)) return { ok: false, reason: "Cette combinaison est réservée par le navigateur." };
    return { ok: true, combo };
  }

  // Autre preset utilisant déjà cette combinaison, ou null.
  function findConflict(presets, presetId, value) {
    const combo = normalize(value);
    if (!combo) return null;
    return (presets || []).find((preset) => preset && preset.id !== presetId && normalize(preset.shortcut) === combo) || null;
  }

  function findPresetByCombo(presets, combo) {
    const wanted = normalize(combo);
    if (!wanted) return null;
    return (presets || []).find((preset) => preset && normalize(preset.shortcut) === wanted) || null;
  }

  // Propose Ctrl+Alt+1 … Ctrl+Alt+9 pour le premier créneau libre.
  function suggest(presets, presetId) {
    for (let n = 1; n <= 9; n += 1) {
      const combo = `Ctrl+Alt+${n}`;
      if (!findConflict(presets, presetId, combo)) return combo;
    }
    return "";
  }

  // Ne pas intercepter la frappe dans un champ de saisie.
  // Champ de TEXTE (texte, zone de texte, contenteditable) : toujours ignoré, on est en train d'écrire.
  // Autre contrôle qui garde le focus après un clic (case à cocher, curseur, liste déroulante, bouton radio…) :
  // seules les touches SANS Ctrl/Alt/Méta lui appartiennent (flèches, espace…). Sans cette distinction, un raccourci
  // « Ctrl+Alt+1 » restait muet tant qu'un curseur ou une case venait d'être cliqué, jusqu'à ce que le focus bouge ailleurs.
  const TEXT_INPUT_TYPES = new Set(["", "text", "search", "email", "url", "tel", "password", "number",
    "date", "datetime-local", "month", "time", "week"]);
  function isTypingTarget(target, event) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = String(target.tagName || "").toLowerCase();
    if (tag === "textarea") return true;
    if (tag === "input") {
      if (TEXT_INPUT_TYPES.has(String(target.type || "").toLowerCase())) return true;
    } else if (tag !== "select") {
      return false;
    }
    return !(event && (event.ctrlKey || event.altKey || event.metaKey));
  }

  global.AvatarShortcuts = { comboFromEvent, normalize, validate, findConflict, findPresetByCombo, suggest, isTypingTarget };
  if (typeof module !== "undefined" && module.exports) module.exports = global.AvatarShortcuts;
})(typeof window !== "undefined" ? window : globalThis);
