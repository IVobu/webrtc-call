// V35.0 : raccourcis globaux Windows via le lanceur (RegisterHotKey) et le serveur local.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const server = read("server.js");
const client = read("public", "client.js");
const launcher = read("launcher", "Launcher.ps1");

assert.match(server, /globalShortcutCombos = new Map\(\)/);
assert.match(server, /GLOBAL_COMBO_PATTERN/);
assert.match(server, /app\.get\("\/api\/global-shortcuts"/);
assert.match(server, /app\.post\("\/api\/global-shortcut"/);
assert.match(server, /io\.emit\("global-shortcut"/);
assert.match(server, /socket\.on\("global-shortcuts"/);
assert.match(server, /sanitizeGlobalCombos/);

assert.match(client, /function runShortcutCombo\(combo\)/);
assert.match(client, /window\.ShortcutsMenu\.dispatch\(combo\)/);
assert.match(client, /socket\.on\("global-shortcut"/);
assert.match(client, /socket\.emit\("global-shortcuts", \{ combos \}\)/);
assert.match(client, /isGlobalShortcutCombo/);
assert.match(client, /\/\^\(\?:Ctrl\|Alt\|Shift\|Meta\)\\\+\//);
assert.match(client, /setInterval\(publishGlobalShortcuts, 5000\)/);

assert.match(launcher, /WrtcHotkeyWindow/);
assert.match(launcher, /RegisterHotKey/);
assert.match(launcher, /WM_HOTKEY = 0x0312/);
assert.match(launcher, /MOD_NOREPEAT/);
assert.match(launcher, /\/api\/global-shortcuts/);
assert.match(launcher, /\/api\/global-shortcut/);
assert.match(launcher, /Process-GlobalHotkeys/);
assert.match(launcher, /Convert-HotkeyToKey/);
assert.match(launcher, /0xB000/);
assert.ok(!/globalShortcutCombos[\s\S]{0,200}profile/i.test(server), "aucun profil n'est mêlé aux raccourcis");

console.log("global-shortcuts.test.js OK");
