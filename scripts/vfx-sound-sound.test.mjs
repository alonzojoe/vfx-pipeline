// Run: node scripts/vfx-sound-sound.test.mjs  — the sound script bundled with skills/vfx-sound
import assert from "node:assert/strict";
import { place } from "../skills/vfx-sound/scripts/sound.mjs";

// a kit: every cue has 3 variants (the kit.json the script writes)
const kit = Object.fromEntries(["pop", "tap", "swish", "whoosh", "ding", "chime", "wobble", "riser"].map((cue) =>
  [cue, [1, 2, 3].map((n) => ({ file: `${cue}-${n}.wav`, dur: cue === "riser" ? 1.2 : 0.3 }))]));
const cues = [
  { at: 1, kind: "card" }, { at: 2, kind: "card" }, { at: 3, kind: "question" }, { at: 4, kind: "arrow" }, { at: 4.35, kind: "land" },
  { at: 5, kind: "fact" }, { at: 6, kind: "swap" }, { at: 7, kind: "card" }, { at: 8, kind: "card" }, { at: 9, kind: "tip" },
  { at: 10, kind: "cta" }, { at: 11, kind: "end" },
];
const s = place(cues, kit, "venom-poison");

// each moment gets its kind of sound; the end gets none; the riser ends right as the call starts
const file = (at) => s.filter((x) => Math.abs(x.at - at) <= 0.02).map((x) => x.src.replace(/-\d\.wav$/, ""));
assert.deepEqual(file(1), ["assets/sfx/pop"]);
assert.deepEqual(file(3), ["assets/sfx/wobble"]);
assert.deepEqual(file(4), ["assets/sfx/swish"]);
assert.deepEqual(file(4.35), ["assets/sfx/tap"]);
assert.deepEqual(file(5), ["assets/sfx/ding"]);
assert.deepEqual(file(6), ["assets/sfx/whoosh"]);
assert.deepEqual(file(10), ["assets/sfx/chime"]);
assert.deepEqual(file(11), []);
const riser = s.find((x) => x.src.includes("riser"));
assert.ok(Math.abs(riser.at + riser.dur - 10) <= 0.02, `riser ends at ${riser.at + riser.dur}`);

// never the same sample twice in a row for a cue; small timing and level drift, so it doesn't sound machine-made
const pops = s.filter((x) => x.src.includes("pop")).map((x) => x.src);
assert.equal(pops.length, 4);
pops.slice(1).forEach((p, k) => assert.notEqual(p, pops[k]));
for (const x of s.filter((y) => !y.src.includes("riser"))) {
  const cue = cues.find((c) => x.at >= c.at && x.at - c.at <= 0.02);
  assert.ok(cue, `${x.src} at ${x.at} drifts more than 20 ms`);
}
assert.ok(new Set(s.map((x) => x.volume)).size > 3, "levels vary");
assert.ok(s.every((x) => x.volume > 0 && x.volume <= 0.6), "sounds stay under the voice");

// the same reel gets the same mix every time (renders are repeatable), another reel a different one
assert.deepEqual(place(cues, kit, "venom-poison"), s);
assert.notDeepEqual(place(cues, kit, "lava-magma"), s);

console.log("vfx-sound sound ✓");
