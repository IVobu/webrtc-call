"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const client = read("public/client.js");
const board = read("public/whiteboard.js");

// Numéro d'anonyme : de 1 à 99 chiffres, jamais de zéro en tête.
const source = client.match(/function randomAnonymousName\(\) \{[\s\S]*?\r?\n\}/)[0];
const make = (random) => new Function("Math", source + "; return randomAnonymousName();")({ floor: Math.floor, random });
assert(/^Anonyme 0$/.test(make(() => 0)), "0 au minimum");
assert(/^Anonyme 99$/.test(make(() => 0.999999)), "99 au maximum");
assert(read("server.js").includes("ANONYMOUS_NAME = /^Anonyme \\d{1,2}$/"), "même règle côté serveur");

// Tailles : affichées, personnalisables, sans raccourci clavier.
assert(board.includes("wb-custom-size") && board.includes("node.textContent = value"), "tailles affichées et libres");
assert(!board.includes("Digit[1-5]"), "plus de raccourcis de taille");
console.log("v35-47.test.js OK");
