"use strict";
// Session 20 : volume 300 % (barre bloquée à 200 %), avatar relayé après modification dans la fenêtre des presets,
// masquer / réafficher un partage (taille conservée + premier plan), section « Reactive image » du rail.
const assert = require("node:assert/strict");
const fs = require("node:fs");

const js = fs.readFileSync("public/client.js", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");

// 1. Volume : plafond 300 %, barres physiquement limitées à 200 %, saisie manuelle au-delà.
assert.match(js, /const VOLUME_MAX_PERCENT = 300;/);
assert.match(js, /const VOLUME_SLIDER_MAX_PERCENT = 200;/);
assert.equal((js.match(/\.max = String\(VOLUME_SLIDER_MAX_PERCENT\)/g) || []).length, 2, "participant et partage : barre à 200 %");
assert.equal((js.match(/volumeNumber\.max = String\(VOLUME_MAX_PERCENT\)/g) || []).length, 2, "participant et partage : saisie jusqu'à 300 %");
assert.match(js, /Math\.min\(VOLUME_MAX_PERCENT, Math\.round\(percentage\)\)/);

// 2. Avatar : les cases « animer » / « griser » changées dans la fenêtre des presets sont relues et renvoyées ;
//    le profil est allégé s'il dépasse la limite Socket.io.
assert.match(js, /function syncAvatarPreferencesFromStorage\(\)/);
assert.match(js, /const preferencesChanged = syncAvatarPreferencesFromStorage\(\);\s*if \(changed \|\| preferencesChanged\) sendAvatarProfile\(\);/);
assert.match(js, /function fitAvatarProfileToLimit\(data\)/);
assert.match(js, /fitAvatarProfileToLimit\(\{\s*type: "avatar-profile"/);

// 3. Masquer / réafficher : l'emplacement n'est plus effacé, le partage repasse au premier plan.
{
  const fn = js.slice(js.indexOf("function applyPeerScenePreferences"), js.indexOf("function publishCameraState"));
  assert.ok(!/shareLayouts\.delete/.test(fn), "masquer ne doit pas effacer l'emplacement mémorisé");
  assert.match(fn, /if \(wasHidden\) bringShareTileToFront\(tile\)/);
  const hide = js.slice(js.indexOf("function setShareTileHidden"), js.indexOf("function setOwnShareVisible"));
  assert.match(hide, /applyShareLayout\(tile, remembered\)/);
  assert.match(hide, /bringShareTileToFront\(tile\)/);
}

// 4. Section « Reactive image » du rail, au-dessus de « Réglages », avec les presets d'accès rapide.
{
  const reactive = html.indexOf('id="reactive-section"');
  const settings = html.indexOf('id="settings-section"');
  assert.ok(reactive > 0 && reactive < settings, "Reactive image est au-dessus de Réglages");
  const block = html.slice(reactive, settings);
  for (const id of ["settings-reactive-open", "settings-avatar-preset-dropdown", "settings-avatar-preset-grid"]) {
    assert.ok(block.includes(`id="${id}"`), `${id} dans la section Reactive image`);
  }
  const settingsBlock = html.slice(settings, settings + 3000);
  assert.ok(!settingsBlock.includes('id="settings-avatar-preset-grid"'), "plus de presets dans Réglages");
}

console.log("session20 : OK");

// 5. Animation au repos + menus « Paramétrage état parole / repos ».
{
  const AA = require("../public/avatar-anim.js");
  const n = AA.normalize({});
  assert.equal(n.idleStyle, "none", "défaut : pas d'animation au repos (comportement historique)");
  assert.equal(AA.normalize({ idleStyle: "pulse", idleAmplitude: 99, idleSpeed: 9999 }).idleAmplitude, 20);
  assert.equal(AA.normalize({ idleStyle: "pulse", idleSpeed: 9999 }).idleSpeed, 3000);
  assert.equal(AA.normalize({ idleStyle: "bogus" }).idleStyle, "none");
  const mk = () => {
    const set = new Set();
    return { classList: { toggle: (c, on) => (on ? set.add(c) : set.delete(c)), remove: (c) => set.delete(c), add: (c) => set.add(c), contains: (c) => set.has(c) },
      style: { props: {}, setProperty(k, v) { this.props[k] = v; } }, dataset: {}, set };
  };
  const anim = { style: "bounce", amplitude: 8, speed: 400, idleStyle: "sway", idleAmplitude: 2, idleSpeed: 1500 };
  const rest = mk();
  AA.apply([rest], false, anim, { animate: true, dim: true });
  assert.ok(rest.set.has("avatar-anim-sway") && rest.set.has("avatar-bounce"), "repos : style de repos appliqué");
  assert.equal(rest.style.props["--av-amp"], "2px");
  assert.equal(rest.style.props["--av-speed"], "1500ms");
  AA.apply([rest], true, anim, { animate: true, dim: true });
  assert.ok(rest.set.has("avatar-anim-bounce") && !rest.set.has("avatar-anim-sway"), "parole : style de parole");
  assert.equal(rest.style.props["--av-amp"], "8px");
  const quiet = mk();
  AA.apply([quiet], false, { style: "bounce", idleStyle: "none" }, { animate: true, dim: true });
  assert.ok(![...quiet.set].some((c) => c.startsWith("avatar-anim-")) && !quiet.set.has("avatar-bounce"), "repos sans style : immobile");
  const noSpeechAnim = mk();
  AA.apply([noSpeechAnim], false, anim, { animate: false, dim: true });
  assert.ok(noSpeechAnim.set.has("avatar-anim-sway"), "l'option « animer quand on parle » ne coupe pas l'animation de repos");

  const ph = fs.readFileSync("public/avatar-presets.html", "utf8");
  const speech = ph.indexOf('id="ap-speech-menu"');
  const idle = ph.indexOf('id="ap-idle-menu"');
  assert.ok(speech > 0 && idle > speech);
  assert.match(ph, /<details class="ap-group ap-collapsible" id="ap-speech-menu"[^>]*>\s*<summary>Paramétrage état parole<\/summary>/);
  assert.match(ph, /<details class="ap-group ap-collapsible" id="ap-idle-menu"[^>]*>\s*<summary>Paramétrage état repos<\/summary>/);
  for (const id of ["ap-animate", "ap-style", "ap-spring"]) assert.ok(ph.indexOf(`id="${id}"`) > speech && ph.indexOf(`id="${id}"`) < idle, `${id} dans le menu parole`);
  for (const id of ["ap-idle-style", "ap-idle-amplitude", "ap-idle-speed", "ap-dim", "ap-dim-opacity", "ap-fade-out"]) assert.ok(ph.indexOf(`id="${id}"`) > idle, `${id} dans le menu repos`);
  assert.equal((ph.match(/<details/g) || []).length, (ph.match(/<\/details>/g) || []).length, "details équilibrés");
  assert.equal((ph.match(/<fieldset/g) || []).length, (ph.match(/<\/fieldset>/g) || []).length, "fieldset équilibrés");
}
console.log("session20 (repos) : OK");
