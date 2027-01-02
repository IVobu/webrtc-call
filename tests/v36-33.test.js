// V36.33 : l'exe interroge le dépôt officiel par défaut et ne met à jour que vers plus récent (sans réseau).
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

let asked = 0;
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name !== "electron") return load.call(this, name, ...rest);
  return { app: { isPackaged: true, getVersion: () => "36.33.0" }, BrowserWindow: class {},
    dialog: { showMessageBoxSync: () => { asked += 1; return 1; } } }; // « Plus tard »
};
const { update, DEFAULT_REPO } = require("../desktop/updater.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wrtc-maj-"));
process.env.PORTABLE_EXECUTABLE_FILE = path.join(dir, "Webrtc_Call.exe");
let tag, url;
global.fetch = async (u) => {
  url = u;
  return new Response(JSON.stringify({ tag_name: tag, assets: [{ name: "Webrtc_Call.exe" }] }));
};

(async () => {
  assert.strictEqual(DEFAULT_REPO, "IVobu/webrtc-call");
  for (tag of ["v36.21.0", "v36.33.0"]) await update([dir]);
  assert.strictEqual(asked, 0); // plus ancienne ou identique : rien
  assert.ok(url.includes("/repos/IVobu/webrtc-call/releases/latest"));
  tag = "v36.34.0";
  await update([dir]);
  assert.strictEqual(asked, 1); // plus récente : proposée
  fs.writeFileSync(path.join(dir, "update.json"), '{"repo":"moi/app"}');
  await update([dir]);
  assert.ok(url.includes("/repos/moi/app/")); // un réglage personnel reste prioritaire
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("v36-33.test.js OK");
})().catch((error) => { console.error(error); process.exit(1); });
