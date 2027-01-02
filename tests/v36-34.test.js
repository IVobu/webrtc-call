// V36.34 : géométrie des murs et portes.
const assert = require("assert");
const { crosses, polygon, clean } = require("../public/jdr-vision.js");
const a = { x: 100, y: 450 }, b = { x: 700, y: 450 };
const wall = { x1: 400, y1: 0, x2: 400, y2: 900 };
assert.ok(crosses(a, b, [wall]));
assert.ok(!crosses(a, b, [{ ...wall, door: true, open: true }]));
assert.ok(polygon(a, [wall]).every((p) => p.x <= 400.5));
assert.ok(polygon(a, []).some((p) => p.x > 1599));
assert.strictEqual(clean([wall, { x1: "0" }, null]).length, 1);
console.log("v36-34.test.js OK");
