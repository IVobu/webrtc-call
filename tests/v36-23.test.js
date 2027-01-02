const assert = require("assert");
const fs = require("fs");
const path = require("path");

const source = fs.readFileSync(path.join(__dirname, "../public/client.js"), "utf8");
const code = source.match(/function forceMonoMic[\s\S]*?\r?\n}/)[0];
const forceMonoMic = new Function(`${code}; return forceMonoMic;`)();

const section = (pt) => `m=audio 9 UDP/TLS/RTP/SAVPF ${pt}\r\na=rtpmap:${pt} opus/48000/2\r\na=fmtp:${pt} maxplaybackrate=48000;stereo=1;useinbandfec=1\r\n`;
const out = forceMonoMic({ type: "answer", sdp: `v=0\r\n${section(109)}${section(109)}` });
const [, mic, share] = out.sdp.split(/(?=^m=)/m);
assert.strictEqual(out.type, "answer");
assert(mic.includes("a=fmtp:109 maxplaybackrate=48000;useinbandfec=1;stereo=0;sprop-stereo=0\r\n"), "micro en mono");
assert(share.includes("stereo=1;"), "son du partage inchangé");
console.log("v36-23 OK");
