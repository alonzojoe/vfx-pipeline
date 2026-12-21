// Run: node scripts/vfx-review-review.test.mjs  — the review script bundled with skills/vfx-review
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { originality } from "../skills/vfx-review/scripts/review.mjs";

const reel = (pairs, lines, cards = {}) => ({ pairs, lines, cards });
const venom = reel([["venom", "poison"], ["lava", "magma"]], [
  { text: "Snakes aren't poisonous. They're venomous!" },
  { text: "This is venom.", pair: 0, show: "venom" }, { text: "This is poison.", pair: 0, show: "poison" },
  { text: "What's the difference?", pair: 0, question: true },
  { text: "Venom gets in when something bites you.", pair: 0, focus: "venom" },
  { text: "One dart frog carries about 1 milligram.", pair: 0, focus: "poison" },
  { text: "This is lava.", pair: 1, show: "lava" }, { text: "This is magma.", pair: 1, show: "magma" },
  { text: "How are they different?", pair: 1, question: true },
  { text: "Lava is about 1,100 degrees.", pair: 1, focus: "lava" },
  { text: "My trick? If it bit you, it's venom.", creator: true },
  { text: "Follow for more!", cta: "follow" },
], { venom: { label: "Venom", color: "#2f6bff", art: "<svg/>" }, poison: { label: "Poison", color: "#16a34a" } });
const rows = [{ reel: "rain-snow", topic: "Rain vs Snow + Hail vs Sleet", hook: "question" }];
const level = (r, rule) => r.results.filter((x) => x.rule === rule).map((x) => x.level);

// a new topic, a real example per comparison, the creator's own line: nothing fails
let r = originality("venom-poison", venom, { "rain-snow": reel([["rain", "snow"]], [{ text: "Rain or snow?" }]) }, rows);
assert.equal(r.pass, true, JSON.stringify(r.results));
assert.deepEqual(level(r, "repetitive"), ["ok"]);

// a topic that was already logged fails, from the TOPICS.md row alone or from an earlier reel's script
r = originality("venom-again", venom, {}, [...rows, { reel: "bites", topic: "Poison vs Venom", hook: "number" }]);
assert.deepEqual(level(r, "repetitive"), ["fail"]);
assert.match(r.results.find((x) => x.rule === "repetitive").msg, /poison vs venom.*bites/i);
r = originality("venom-again", venom, { "venom-poison": venom }, rows);
assert.equal(r.pass, false);
assert.ok(level(r, "template").includes("fail"), "the same script word for word fails");

// a comparison without a number, no creator's line, a drafted line, an odd question: each is named
const thin = reel([["a", "b"]], [
  { text: "This is A.", pair: 0, show: "a" }, { text: "This is B.", pair: 0, show: "b" },
  { text: "Which one is which?", pair: 0, question: true }, { text: "A is old and B is new.", pair: 0, focus: "a" },
  { text: "Like for more!", cta: "like" },
]);
r = originality("thin", thin, {}, []);
assert.deepEqual(level(r, "educational"), ["fail"]);
assert.deepEqual(level(r, "perspective"), ["fail"]);
// "one" or "half" in passing isn't an example: the number has to be one ("This one bites" fails, "2,000 times" passes)
const words = (text) => ({ ...thin, lines: thin.lines.map((l) => (l.focus ? { ...l, text } : l)) });
assert.deepEqual(level(originality("thin", words("This one bites, and that one is half as bad."), {}, []), "educational"), ["fail"]);
assert.deepEqual(level(originality("thin", words("A is about 2,000 times older."), {}, []), "educational"), ["ok"]);
assert.deepEqual(level(originality("thin", words("A is a million years older."), {}, []), "educational"), ["ok"]);
assert.deepEqual(level(r, "question"), ["warn"]);
assert.deepEqual(level(r, "slideshow"), ["warn"]);
r = originality("thin", { ...thin, lines: [...thin.lines, { text: "My take: B wins.", creator: true, draft: true }] }, {}, []);
assert.deepEqual(level(r, "perspective"), ["warn"]);

// the same kind of hook as the previous reel is a warning (the previous row opened with a question too)
r = originality("venom-poison", { ...venom, lines: [{ text: "Venom or poison?" }, ...venom.lines.slice(1)] }, {}, rows);
assert.deepEqual(level(r, "storyline"), ["warn"]);
// "X aren't Y!" busts a myth; the kind the reel logged in TOPICS.md wins over the guess from its words
const myth = { ...venom, lines: [{ text: "Shooting stars aren't stars!" }, ...venom.lines.slice(1)] };
const prevMyth = [{ reel: "earlier", topic: "Rain vs Snow", hook: "myth" }];
assert.match(originality("x", myth, {}, prevMyth).results.find((o) => o.rule === "storyline").msg, /the hook is a myth/);
r = originality("x", myth, {}, [...prevMyth, { reel: "x", topic: "Venom vs Poison + Lava vs Magma", hook: "number" }]);
assert.deepEqual(level(r, "storyline"), ["ok"]);
// every rule is shown, passing or not, so none looks missing
assert.deepEqual([...new Set(originality("venom-poison", venom, {}, rows).results.map((o) => o.rule))].sort(),
  ["educational", "perspective", "question", "repetitive", "slideshow", "storyline", "template"]);

// the command: an empty first frame fails the review; one with the hook on it passes that row
const dir = mkdtempSync(join(tmpdir(), "vfx-review-"));
try {
  const R = join(dir, "reels", "venom-poison");
  mkdirSync(join(R, "out"), { recursive: true });
  writeFileSync(join(R, "script.json"), JSON.stringify(venom));
  const video = (name, draw) => spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `color=white:s=1080x1920:r=30:d=16${draw}`,
    "-f", "lavfi", "-i", "sine=f=220:d=16", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", join(R, "out", name)]);
  video("empty.mp4", "");
  const run = (name) => spawnSync("node", [new URL("../skills/vfx-review/scripts/review.mjs", import.meta.url).pathname, R, join(R, "out", name)], { encoding: "utf8" });
  let out = run("empty.mp4");
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /✗ \| Hook on screen at frame 0 \| 0%/);
  assert.match(readFileSync(join(R, "out", "review", "REPORT.md"), "utf8"), /Hook on screen at frame 0/);
  video("hook.mp4", ",drawbox=x=100:y=250:w=880:h=500:color=black:t=fill");
  out = run("hook.mp4");
  assert.match(out.stdout, /✓ \| Hook on screen at frame 0 \| \d\d%/);
  assert.match(out.stdout, /✓ \| Size 1080x1920/);
} finally { rmSync(dir, { recursive: true, force: true }); }

console.log("vfx-review review ✓");
