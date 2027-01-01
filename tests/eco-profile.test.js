"use strict";
// Session 8 : mode éco complet + sauvegarde / réinitialisation du profil (vérification du code et du HTML ;
// le comportement réel a été contrôlé dans Chromium).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
const client = read("client.js");
const html = read("index.html");
const profileSync = read("profile-sync.js");

// Mode éco : plancher d'envoi et de réception, rétabli en le coupant. Les limiteurs réseau/CPU
// ont été retirés du projet (session 13) : le mode éco est autonome.
assert.match(client, /const ECO_TIER = "140"/);
assert.match(client, /const ECO_FPS = 1/);
assert.match(client, /function ecoSendLimits\(\) \{\s*if \(!ecoProfile\) return null;\s*return \{ maxBitrate: 200_000, maxHeight: Number\(ECO_TIER\), maxFps: ECO_FPS \};\s*\}/);
assert.match(client, /async function applyEcoToCamera\(\)/);
assert.match(client, /function applyEcoSendLimits\(\) \{[\s\S]*?reapplyPendingShareQualities\(\);[\s\S]*?return applyEcoToCamera\(\);/);
assert.match(client, /function ecoEnforceReceive\(\) \{[\s\S]*?const ceiling = ecoProfile \? \{ quality: ECO_TIER, fps: String\(ECO_FPS\) \} : \{ quality: "auto", fps: "auto" \};/);
assert.match(client, /function startEcoLoop\(\) \{[\s\S]*?ecoEnforceReceive\(\), ECO_TICK_MS\)/);
assert.match(client, /function ecoReset\(\)/);
assert.match(client, /ecoModeInput\.addEventListener\("change", \(\) => \{ setEcoProfile\(ecoModeInput\.checked\)/);
assert.doesNotMatch(client, /limiterLib|limiterSendLimits|limiterActive/,
  "les limiteurs réseau/CPU ont été retirés : le mode éco ne doit plus en dépendre");

// Profil : synchro automatique (plus d'export / import manuel), réinitialisation, identité technique jamais copiée.
for (const id of ["profile-sync-state", "profile-link", "profile-create", "profile-unlink", "settings-reset", "profile-status"]) {
  assert.ok(html.includes(`id="${id}"`), `élément ${id} absent de index.html`);
}
assert.match(client, /PROFILE_EXCLUDED_KEYS = new Set\(\[CLIENT_ID_STORAGE_KEY\]\)/);
assert.ok(!html.includes('id="profile-export"') && !html.includes('id="profile-import"'), "export/import manuels retirés");
assert.ok(html.includes('<script src="profile-sync.js"></script>'), "profile-sync.js non chargé");
assert.ok(html.indexOf("profile-sync.js") < html.indexOf("client.js"), "profile-sync.js doit précéder client.js");
assert.match(client, /function resetSettingsToDefaults\(\)/);
assert.match(client, /const keep = new Set\(\[CLIENT_ID_STORAGE_KEY, NAME_STORAGE_KEY, AVATAR_STORAGE_KEY, AVATAR_ACTIVE_STORAGE_KEY\]\)/);
assert.match(profileSync, /storage\.persist\(\)/, "le stockage durable est demandé par profile-sync.js");
console.log("eco-profile : OK");
