// V35.4 : le profil redevient strictement un fichier local. Aucune route serveur, aucun pseudo.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");

const server = read("server.js");
assert.ok(!/\/api\/profile/.test(server), "la route /api/profile doit avoir disparu");
assert.ok(!/PROFILE_DIR|profileRequestAllowed|PROFILE_MAX_BYTES/.test(server), "le stockage serveur du profil doit avoir disparu");

const sync = read("public", "profile-sync.js");
new Function(sync); // syntaxe
for (const re of [
  /restoreFromServer/,
  /serverOffer/,
  /pushToServer/,
  /checkServer/,
  /scheduleServerSave/,
  /serverTick/,
  /SERVER_HEADERS/,
  /Récupérer mon profil/,
  /Profil serveur/,
  /fetch\("\/api\/profile/,
]) assert.ok(!re.test(sync), `la logique serveur ne doit plus exister : ${re}`);
assert.match(sync, /removeItem\("wrtc-profile-server-v1"\)/, "l'ancienne autorisation par pseudo doit être purgée");
assert.match(sync, /inCall\(\)/, "le garde-fou pendant un appel est absent");
assert.match(sync, /tu n'as pas été déconnecté/, "le message de non-déconnexion est absent");
assert.match(sync, /startIn: "documents"/, "le sélecteur Ouvrir doit proposer Documents");
assert.strictEqual((sync.match(/startIn: "downloads"/g) || []).length, 1, "le repli Créer doit proposer Téléchargements");
assert.match(sync, /lecture seule/, "l'avertissement de lecture seule est absent");
assert.match(sync, /async function importReadOnly\(\)/, "le repli d'import en lecture seule doit rester disponible");
assert.match(sync, /state\.mode = "needs-permission"/, "un fichier ouvert sans écriture doit demander l'autorisation");
assert.match(sync, /bannerButton\("Activer la sauvegarde"/, "le bouton d'activation de la sauvegarde est absent");
assert.match(sync, /bannerButton\("Choisir en écriture"/, "le repli par le sélecteur d'écriture est absent");
assert.match(sync, /async function relinkForWrite\(\)/, "la fonction de réautorisation par Enregistrer sous est absente");
assert.match(sync, /showSaveFilePicker\(\{\s*id: PICKER_ID,\s*suggestedName: state\.fileName \|\| FILE_NAME,\s*startIn: "documents"/, "le sélecteur d'écriture doit proposer le fichier existant dans Documents");
assert.match(sync, /writeDenied = permission === "denied"/, "le refus mémorisé doit être suivi");
assert.match(sync, /syncFromFile\(\{ readOnly: true \}\)/, "le profil doit se charger même sans autorisation d'écriture");
assert.match(sync, /queryPermission\(\{ mode: "readwrite" \}\)/, "la permission d'écriture doit être vérifiée");
assert.match(sync, /réglages du site/, "l'aide pour débloquer l'édition de fichiers est absente");
assert.ok(!/showOpenFilePicker\(\{[^}]*mode: "readwrite"/.test(sync), "showOpenFilePicker n'accepte pas l'option mode");
assert.match(sync, /bannerButton\("Retrouver mon fichier"/, "bouton fichier absent du bandeau");
assert.match(sync, /bannerButton\("Créer mon fichier"/, "bouton de création absent du bandeau");

// V35.7 : écriture du profil fiable
assert.match(sync, /async function askPersistOnce\(\)/, "storage.persist() doit être demandé à part de l'écriture du fichier");
assert.ok(!/Promise\.all\(\[filePromise, persistPromise\]\)/.test(sync), "la demande d'écriture ne doit plus partir en même temps que storage.persist()");
assert.match(sync, /written\.size !== expectedBytes/, "l'écriture doit être relue (taille) pour détecter un fichier non écrit");
assert.match(sync, /async function linkExisting\(\)[\s\S]*?showOpenFilePicker\(\{ id: PICKER_ID, startIn: "documents"/, "« Retrouver » doit ouvrir la fenêtre Ouvrir normale et charger le profil");
assert.match(sync, /state\.unsaved = true/, "les modifications non sauvegardées doivent être signalées");

const html = read("public", "index.html");
assert.ok(!/profile-server-restore|Profil serveur/.test(html), "le bouton serveur doit avoir disparu de l'interface");
assert.match(html, /id="profile-link"/);
assert.match(html, /id="profile-create"/);
assert.match(html, /id="profile-authorize"/, "le bouton permanent d'autorisation est absent des réglages");

const ignore = read(".gitignore");
assert.match(ignore, /^data\/$/m, "le dossier data/ doit rester ignoré");

const { createCore, constants } = require("../public/profile-sync.js");
assert.equal(typeof createCore, "function");
assert.equal(constants.APP, "webrtc-call-profile");
console.log("profile-server.test.js OK (profil fichier uniquement)");
