"use strict";
// Session 21 : avatar temporaire (second raccourci : durée + toujours / parole / silence) et flèche « Remonter » du partage.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const AT = require("../public/avatar-temp.js");
const AA = require("../public/avatar-anim.js");

// 1. Réglages : normalisation, lecture / écriture, conflits.
{
  assert.deepEqual(AT.normalizeEntry({}), { combo: "", seconds: 5, mode: "always" });
  assert.equal(AT.normalizeEntry({ combo: "F2", seconds: 9999 }).seconds, 600);
  assert.equal(AT.normalizeEntry({ combo: "F2", seconds: 0 }).seconds, 1);
  assert.equal(AT.normalizeEntry({ combo: "F2", mode: "bogus" }).mode, "always");
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  let map = AT.read(storage);
  assert.deepEqual(map, {});
  map = AT.setEntry(map, "a", { combo: "F2", seconds: 8, mode: "speaking" });
  map = AT.setEntry(map, "b", { combo: "F3" });
  assert.ok(AT.write(storage, map));
  assert.deepEqual(AT.read(storage).a, { combo: "F2", seconds: 8, mode: "speaking" });
  assert.equal(AT.findByCombo(map, "F3", ["a", "b"]).presetId, "b");
  assert.equal(AT.findByCombo(map, "F3", ["a"]), null, "avatar supprimé ignoré");
  assert.equal(AT.findConflict(map, "F2", "b").presetId, "a");
  assert.equal(AT.findConflict(map, "F2", "a"), null, "pas de conflit avec soi-même");
  assert.equal(Object.keys(AT.setEntry(map, "a", { combo: "" })).includes("a"), false, "combo vide = réglage retiré");
  assert.equal(Object.keys(AT.removeEntry(map, "b")).includes("b"), false);
}

// 2. Composition : parole seule / silence seul / toujours.
{
  const base = { idle: "data:image/png;base64,BI", talking: "data:image/png;base64,BT", mutedImage: "data:image/png;base64,BM", deafenedImage: "", anim: { style: "pulse", amplitude: 3, idleStyle: "sway" } };
  const temp = { idle: "data:image/png;base64,TI", talking: "data:image/png;base64,TT", mutedImage: "", deafenedImage: "data:image/png;base64,TD", anim: { style: "shake", amplitude: 12, idleStyle: "pulse", idleAmplitude: 9 } };
  const speaking = AT.compose(base, temp, "speaking", AA.normalize);
  assert.equal(speaking.idle, base.idle, "parole seule : au repos on garde l'avatar d'avant");
  assert.equal(speaking.talking, temp.talking, "parole seule : en parlant, l'avatar temporaire");
  assert.equal(speaking.mutedImage, base.mutedImage);
  assert.equal(speaking.anim.style, "shake");
  assert.equal(speaking.anim.idleStyle, "sway", "animation de repos de l'avatar de base");
  const silent = AT.compose(base, temp, "silent", AA.normalize);
  assert.equal(silent.idle, temp.idle, "silence seul : au repos, l'avatar temporaire");
  assert.equal(silent.talking, base.talking, "silence seul : en parlant, l'avatar d'avant");
  assert.equal(silent.anim.style, "pulse");
  assert.equal(silent.anim.idleStyle, "pulse");
  const always = AT.compose(base, temp, "always", AA.normalize);
  assert.equal(always.idle, temp.idle);
  assert.equal(always.talking, temp.talking);
  assert.equal(always.mutedImage, "", "toujours : l'avatar temporaire remplace tout, sans emprunter à la base");
  const noTalking = AT.compose(base, { idle: "data:image/png;base64,TI", talking: "" }, "speaking", AA.normalize);
  assert.equal(noTalking.talking, "data:image/png;base64,TI", "sans image « parle », l'image de repos est utilisée");
}

// 3. Contrôleur : durée, retour automatique, annulation, enchaînement.
{
  const presets = { p1: { id: "p1", name: "Avatar 1", idle: "i1", talking: "t1" }, p2: { id: "p2", name: "Avatar 2", idle: "i2", talking: "t2" }, p3: { id: "p3", name: "Avatar 3", idle: "i3", talking: "t3" } };
  let active = "p2";
  const timers = [];
  const shown = [];
  const restored = [];
  const ctrl = AT.createController({
    getActiveId: () => active,
    getPreset: (id) => presets[id] || null,
    normalizeAnim: AA.normalize,
    show: (profile, info) => shown.push({ profile, info }),
    restore: (id) => { restored.push(id); active = id; },
    setTimer: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimer: (t) => { if (t) t.cleared = true; },
  });
  // Je suis sur l'avatar 2, j'appuie sur le raccourci temporaire de l'avatar 1 : 7 s.
  let result = ctrl.trigger("p1", { combo: "F1", seconds: 7, mode: "always" });
  assert.equal(result.action, "started");
  assert.equal(timers[0].ms, 7000);
  assert.equal(shown[0].profile.idle, "i1");
  assert.equal(shown[0].info.baseId, "p2");
  assert.ok(ctrl.isActive());
  // Fin du délai : retour à l'avatar 2.
  timers[0].fn();
  assert.deepEqual(restored, ["p2"]);
  assert.ok(!ctrl.isActive());
  // Même avatar que l'avatar actif : rien à faire.
  assert.equal(ctrl.trigger("p2", { combo: "F2" }).action, "same");
  // Second appui sur le même raccourci pendant le délai : retour immédiat, minuteur annulé.
  ctrl.trigger("p1", { combo: "F1", seconds: 5, mode: "speaking" });
  const t2 = timers[timers.length - 1];
  assert.equal(ctrl.trigger("p1", { combo: "F1", seconds: 5, mode: "speaking" }).action, "cancelled");
  assert.ok(t2.cleared);
  assert.deepEqual(restored, ["p2", "p2"]);
  // Un autre avatar temporaire pendant le délai : la base reste l'avatar 2, le minuteur repart.
  ctrl.trigger("p1", { combo: "F1", seconds: 5, mode: "always" });
  const t3 = timers[timers.length - 1];
  ctrl.trigger("p3", { combo: "F3", seconds: 3, mode: "silent" });
  assert.ok(t3.cleared);
  assert.equal(shown[shown.length - 1].info.baseId, "p2");
  assert.equal(ctrl.getState().tempId, "p3");
  // Le temporaire de l'avatar de base ramène à lui.
  assert.equal(ctrl.trigger("p2", { combo: "F2" }).action, "cancelled");
  // Changement d'avatar « pour de vrai » : on oublie le temporaire sans restaurer.
  ctrl.trigger("p1", { combo: "F1", seconds: 5, mode: "always" });
  const before = restored.length;
  assert.ok(ctrl.forget());
  assert.equal(restored.length, before);
  assert.ok(!ctrl.isActive());
  assert.equal(ctrl.cancel(), false);
  assert.equal(ctrl.trigger("inconnu", { combo: "F9" }).action, "missing");
}

// 4. Branchement : appel, fenêtre des presets, liste des participants.
{
  const js = fs.readFileSync("public/client.js", "utf8");
  const html = fs.readFileSync("public/index.html", "utf8");
  const ph = fs.readFileSync("public/avatar-presets.html", "utf8");
  const pj = fs.readFileSync("public/avatar-presets.js", "utf8");
  const css = fs.readFileSync("public/style.css", "utf8");
  assert.ok(html.includes('<script src="avatar-temp.js"></script>'));
  assert.ok(html.indexOf("avatar-temp.js") < html.indexOf("client.js"));
  assert.ok(ph.includes('<script src="avatar-temp.js"></script>'));
  assert.ok(ph.indexOf("avatar-temp.js") < ph.indexOf("avatar-presets.js"));
  for (const id of ["ap-temp-shortcut", "ap-temp-shortcut-set", "ap-temp-shortcut-clear", "ap-temp-seconds", "ap-temp-mode"]) assert.ok(ph.includes(`id="${id}"`), id);
  for (const value of ["always", "speaking", "silent"]) assert.ok(ph.includes(`<option value="${value}">`), value);
  assert.match(js, /function triggerTempAvatar\(/);
  assert.match(js, /if \(!options\.keepTemp\) avatarTemp\.forget\(\);/, "un vrai changement d'avatar abandonne le temporaire");
  assert.match(js, /avatarTemp\.cancel\(\);\s*try \{/, "l'assemblage temporaire n'est jamais enregistré à la place de l'avatar");
  assert.match(js, /async function persistAvatarState\(\) \{\s*avatarTemp\.cancel\(\);/);
  assert.match(js, /else if \(tempDropped\) sendAvatarProfile\(\);/);
  assert.match(js, /window\.AvatarTemp\.findByCombo\(/);
  assert.match(js, /if \(avatarTemp\.cancel\(\)\) return true;/);
  assert.match(pj, /describeTempClash\(check\.combo\)/, "les raccourcis principaux et de dossier refusent une combinaison temporaire");
  assert.match(pj, /describeTempConflict\(check\.combo, preset\.id\)/);
  // Flèche « Remonter ».
  assert.match(js, /function bringPeerShareToFront\(peerId\)/);
  assert.match(js, /shareFront\.className = "participant-share-front hidden"/);
  assert.match(js, /actions\.append\(shareEye, camEye, whisperButton, muteButton\);\s*shareEye\.after\(shareFront\);/);
  assert.match(js, /querySelector\("\.participant-share-front"\)/, "visible seulement si le participant partage");
  assert.match(js, /event\.track\.addEventListener\("unmute", resumeShare\)/);
  assert.match(css, /\.participant-share-front\.hidden \{ display: none; \}/);
  const fn = js.slice(js.indexOf("function bringPeerShareToFront"), js.indexOf("function applyPeerScenePreferences"));
  assert.match(fn, /bringShareTileToFront\(tile\)/);
  assert.match(fn, /video\.play\(\)/);
  assert.match(fn, /preferences\.share = true/);
}

console.log("session21 : OK");
