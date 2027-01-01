// Session 34 : lanceur unique + lien OBS fixe.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");

// 1. Un seul lanceur : les anciens fichiers sont purgés.
const rootLaunchers = fs.readdirSync(root).filter((f) => /^Lancer WebRTC.*\.(bat|vbs)$/.test(f)).sort();
assert.deepStrictEqual(rootLaunchers, ["Lancer WebRTC.vbs"], "un seul lanceur à la racine (le .vbs se lance plus vite qu'un .bat)");
for (const gone of ["launcher/Launcher-arriere-plan.ps1", "launcher/Choisir-le-mode.ps1", "launcher/Launcher.cs", "launcher/build-launcher.bat", "launcher/ancien", "portable"]) {
  assert.ok(!fs.existsSync(path.join(root, gone)), gone + " doit être supprimé");
}
const vbs = read("Lancer WebRTC.vbs");
for (const flag of ["--auto", "--turn", "--background", "--no-tunnel", "--temporary", "--no-browser"]) assert.ok(vbs.includes(flag), "option " + flag);
assert.match(vbs, /launcher\\Launcher\.ps1/);

// 2. Le lanceur unique : 4 combinaisons TURN x arrière-plan, accès, options avancées, indications de chargement.
const ps = read("launcher", "Launcher.ps1");
assert.ok(ps.charCodeAt(0) === 0xFEFF, "BOM UTF-8 (accents sous PowerShell 5.1)");
assert.equal((ps.match(/\{/g) || []).length, (ps.match(/\}/g) || []).length, "accolades équilibrées");
for (const re of [/\$chkTurn = New-Object Windows\.Forms\.CheckBox/, /\$chkBg = New-Object Windows\.Forms\.CheckBox/, /\$rbTemp/, /\$rbFixed/, /\$rbLocal/, /Options avancées/, /\$pnlAdv/,
  /Chargement des réglages en cours/, /Enregistrement des réglages en cours/, /Réglages chargés/, /Chargement du TURN en cours/, /TURN chargé/,
  /\$env:USE_TURN = "1"/, /Remove-Item Env:USE_TURN/, /Stop-PortOwner/, /function Start-TunnelProcess/, /NOUVEAU LIEN/, /\$fails -ge 3/,
  /turn\.json/, /cloudflare-turn\.json/, /tunnel\.json/, /giphy\.json/, /overlay-server\.json/, /UTF8Encoding\(\$false\)/, /NotifyIcon/]) {
  assert.match(ps, re, String(re));
}
assert.ok(ps.includes("\r\n"), "fins de ligne Windows");

// 3. Lien OBS fixe : toujours http://localhost:3000 (+ pont vers le site de l'hôte pour un invité).
const client = read("public", "client.js");
assert.match(client, /function overlayBaseOrigin\(\)/);
assert.match(client, /http:\/\/localhost:\$\{OBS_LOCAL_PORT\}/);
assert.match(client, /view === "window" \? window\.location\.origin : overlayBaseOrigin\(\)/);
assert.match(client, /announceOverlayServer\(\);/);
const server = read("server.js");
assert.match(server, /app\.get\("\/api\/overlay-server"/);
assert.match(server, /app\.post\("\/api\/overlay-server"/);
assert.match(server, /app\.use\("\/api\/obs-avatar", overlayCors\)/);
assert.match(read("public", "overlay.html"), /overlay-bridge\.js[\s\S]*overlay\.js/);
assert.match(read("public", "overlay.js"), /window\.__overlayServer \? io\(window\.__overlayServer, overlaySocketOptions\) : io\(overlaySocketOptions\)/);
assert.match(read(".gitignore"), /overlay-server\.json/);

// 4. Versionnage : package.json, CHANGELOG, règle dans AGENTS.md.
const pkg = JSON.parse(read("package.json"));
assert.match(pkg.version, /^\d+\.\d+\.0$/, "version X.Y.0");
const label = "V" + pkg.version.split(".").slice(0, 2).join(".");
assert.ok(read("CHANGELOG.md").includes("## " + label), "CHANGELOG.md doit contenir une entrée " + label);
assert.ok(read("AGENTS.md").includes("Versions et trace des modifications"), "règle de version dans AGENTS.md");
assert.match(read("server.js"), /label: "V" \+ String\(packageInfo\.version\)/);
assert.match(read("public", "client.js"), /info\.label \|\| info\.version/);

console.log("session34.test.js OK");
