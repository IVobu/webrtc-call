const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const packageInfo = require(path.join(root, "package.json"));
const port = Number(process.env.PORT) || 3000;
const targetUrl = process.argv[2] || process.env.VERIFY_URL || `http://localhost:${port}`;
let target;
try {
  target = new URL(targetUrl);
} catch {
  console.error(`\n  URL de verification invalide : ${targetUrl}\n`);
  process.exit(1);
}
if (!["http:", "https:"].includes(target.protocol)) {
  console.error(`\n  URL de verification invalide (http/https attendu) : ${targetUrl}\n`);
  process.exit(1);
}
const baseUrl = target.origin;
const requestModule = target.protocol === "https:" ? https : http;

function readGit(args, fallback = "") {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 3000,
      windowsHide: true,
    }).trim();
  } catch {
    return fallback;
  }
}

function request(pathname) {
  return new Promise((resolve, reject) => {
    const req = requestModule.get(
      new URL(pathname, baseUrl),
      {
        headers: {
          "Cache-Control": "no-cache",
          Connection: "close",
        },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(new Error("Delai depasse")));
  });
}

function normalizeDirectory(value) {
  return path.resolve(String(value || "")).toLowerCase();
}

function noServer(error) {
  console.error(`\n  Aucun serveur ne repond sur ${baseUrl}.`);
  console.error("  Lance-le depuis le dossier canonique :");
  console.error(`    cd ${root}`);
  console.error("    npm start\n");
  if (error) console.error(`  Detail : ${error.message}\n`);
  process.exitCode = 1;
}

function oldVersion(problems) {
  console.error("\n  ANCIENNE VERSION OU SERVEUR INCORRECT\n");
  problems.forEach((problem) => console.error(`  - ${problem}`));
  console.error(`\n  Le serveur doit etre lance depuis : ${root}`);
  console.error("  Commande : npm start");
  console.error("  Puis : npm run verify\n");
  process.exitCode = 1;
}

async function main() {
  const expected = {
    branch: readGit(["rev-parse", "--abbrev-ref", "HEAD"], "inconnue"),
    commit: readGit(["rev-parse", "--short", "HEAD"], "inconnu"),
    serverMtimeMs: fs.statSync(path.join(root, "server.js")).mtimeMs,
  };

  let response;
  try {
    response = await request("/api/version");
  } catch (error) {
    noServer(error);
    return;
  }

  if (response.statusCode !== 200) {
    oldVersion([
      `/api/version repond HTTP ${response.statusCode} : le serveur n'est probablement pas la version actuelle.`,
    ]);
    return;
  }

  let info;
  try {
    info = JSON.parse(response.body);
  } catch {
    oldVersion([
      "/api/version ne renvoie pas du JSON : le serveur n'est probablement pas la version actuelle.",
    ]);
    return;
  }

  const problems = [];
  if (info.app !== packageInfo.name) {
    problems.push(`Application servie "${info.app || "inconnue"}", application attendue "${packageInfo.name}".`);
  }
  if (!info.directory) {
    problems.push("Le serveur n'indique pas son dossier de travail.");
  } else if (normalizeDirectory(info.directory) !== normalizeDirectory(root)) {
    problems.push(`Le serveur tourne depuis "${info.directory}" au lieu de "${root}".`);
  }
  if (expected.commit !== "inconnu" && info.commit !== expected.commit) {
    problems.push(`Commit servi "${info.commit}", commit local "${expected.commit}".`);
  }
  if (typeof info.serverMtimeMs !== "number") {
    problems.push("Le serveur n'expose pas la date de server.js : version trop ancienne.");
  } else if (Math.abs(info.serverMtimeMs - expected.serverMtimeMs) > 1500) {
    problems.push("server.js a ete modifie depuis le demarrage : redemarre le serveur.");
  }
  if (!Array.isArray(info.features) || !info.features.includes("screen-share-free-tiles")) {
    problems.push("Le serveur ne declare pas les tuiles de partage deplacables/redimensionnables.");
  }

  try {
    const home = await request("/");
    if (home.statusCode !== 200 || !home.body.includes('id="share-stage"')) {
      problems.push("La page servie ne contient pas #share-stage (ancienne interface de partage).");
    }
  } catch (error) {
    problems.push(`Impossible de verifier la page d'accueil : ${error.message}`);
  }

  try {
    const client = await request("/client.js");
    if (client.statusCode !== 200) {
      problems.push(`client.js repond HTTP ${client.statusCode}.`);
    } else {
      if (!client.body.includes("function registerShareTile")) {
        problems.push("client.js ne contient pas registerShareTile (ancienne version).");
      }
      if (!client.body.includes("share-resize-handle")) {
        problems.push("client.js ne contient pas la poignee de redimensionnement des partages.");
      }
      if (!client.body.includes("data-build-info")) {
        problems.push("client.js n'affiche pas la version servie (ancienne version).");
      }
    }
  } catch (error) {
    problems.push(`Impossible de verifier client.js : ${error.message}`);
  }

  if (problems.length > 0) {
    oldVersion(problems);
    return;
  }

  const dirty = info.dirty ? " (+ modifications locales)" : "";
  console.log("\n  OK - le serveur sert bien la version courante.");
  console.log(`  Dossier : ${info.directory}`);
  console.log(`  Branche : ${info.branch} @ ${info.commit}${dirty}`);
  console.log("  Fonctionnalites : tuiles de partage deplacables/redimensionnables detectees.");
  if (expected.commit === "inconnu") {
    console.log("  Attention : git indisponible, la comparaison de commit a ete ignoree.");
  }
  console.log(`  Verification : ${baseUrl}/api/version\n`);
}

main().catch((error) => {
  console.error("\n  Echec de la verification :", error.message, "\n");
  process.exitCode = 1;
});
