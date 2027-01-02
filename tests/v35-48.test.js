// V35.48 : mise à jour au lancement (dépôt simulé, sans réseau).
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { run, parseRepo } = require("../update.js");

assert.strictEqual(parseRepo("https://github.com/moi/app.git"), "moi/app");
assert.strictEqual(parseRepo("git@github.com:moi/app.git"), "moi/app");
assert.strictEqual(parseRepo("moi/app/"), "moi/app");
assert.strictEqual(parseRepo(""), "");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "wrtc-test-"));
const write = (base, name, text) => {
  fs.mkdirSync(path.dirname(path.join(base, name)), { recursive: true });
  fs.writeFileSync(path.join(base, name), text);
};
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
write(root, "package.json", '{"version":"1.0.0"}');
write(root, "server.js", "ancien");
write(root, "turn.json", "secret");

let sha = "a", version = "1.0.0", calls = [];
const fetcher = async (url) => {
  calls.push(url);
  if (url.includes("/commits/")) return new Response(sha);
  if (url.includes("/contents/")) return new Response(JSON.stringify({ version }));
  return new Response("zip");
};
const extract = (zip, out) => {
  write(out, "depot/server.js", "nouveau");
  write(out, "depot/turn.json", "ecrase");
  write(out, "depot/package.json", JSON.stringify({ version }));
};
const update = () => { calls = []; return run({ root, fetcher, extract }); };

(async () => {
  assert.strictEqual(await update(), false); // pas de lien
  assert.strictEqual(calls.length, 0);
  write(root, "update.json", '\uFEFF{"repo":"moi/app"}');
  await assert.rejects(run({ root, fetcher: async () => { throw new Error("hors ligne"); } }));
  assert.strictEqual(await update(), false); // première fois, même version
  assert.strictEqual(await update(), false); // rien de neuf
  assert.strictEqual(calls.length, 1);
  sha = "b"; version = "0.9.0";
  assert.strictEqual(await update(), false); // dépôt plus ancien
  sha = "c"; version = "1.1.0";
  assert.strictEqual(await update(), true);
  assert.strictEqual(read("server.js"), "nouveau");
  assert.strictEqual(read("turn.json"), "secret");
  assert.strictEqual(await update(), false); // pas de second téléchargement
  sha = "d";
  assert.strictEqual(await update(), false); // nouveau commit, même version : rien
  fs.rmSync(root, { recursive: true, force: true });
  console.log("v35-48.test.js OK");
})().catch((error) => { console.error(error); process.exit(1); });
