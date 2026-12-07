// node scripts/voice-take.test.mjs — same words keep the take; switching engine makes one; switching back restores it
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { takeVoice } from "./voice-take.mjs";

const root = mkdtempSync(join(tmpdir(), "voice-take-"));
const hf = join(root, "hyperframes", "r"), dir = join(root, "input", "r", "voice");
mkdirSync(hf, { recursive: true });
writeFileSync(join(hf, "build.mjs"), `import { readFileSync } from "node:fs";
const s = JSON.parse(readFileSync(new URL("./script.json", import.meta.url), "utf8"));
process.stdout.write(s.lines.map((l) => l.text).join(" ") + "\\n");`);
const script = (voice) => writeFileSync(join(hf, "script.json"), JSON.stringify({ voice, lines: [{ text: "This is a lake." }, { text: "How are they different?" }] }));
const eleven = { id: "liam", model: "m2", speed: 1.08 };
let calls = [];
// fake generator: writes a take whose audio names the engine + voice (no network, no models)
const gen = ({ want, dir: d, textFile }) => {
  calls.push(`${want.engine}:${want.voice}`);
  writeFileSync(join(d, "script.mp3"), `audio ${want.engine} ${want.voice}`);
  writeFileSync(join(d, "script.words.json"), JSON.stringify({ text: readFileSync(textFile, "utf8").trim(), voice: want.voice, model: want.model, ...(want.engine === "free" ? { engine: "free" } : {}) }));
};
const run = () => takeVoice("r", { root, gen, log: () => {} }).action;
const audio = () => readFileSync(join(dir, existsSync(join(dir, "script.raw.mp3")) ? "script.raw.mp3" : "script.mp3"), "utf8");

try {
  script(eleven);
  assert.equal(run(), "made");
  assert.equal(JSON.parse(readFileSync(join(dir, "script.words.json"), "utf8")).engine, "elevenlabs", "engine stamped on old-style timings");
  assert.equal(run(), "kept", "same words + voice: no new take");
  // voice-fx would rename script.mp3 → script.raw.mp3 and enhance; the kept take must be the raw one
  writeFileSync(join(dir, "script.raw.mp3"), "audio elevenlabs liam"); writeFileSync(join(dir, "script.mp3"), "enhanced");
  writeFileSync(join(dir, "script.fx.json"), "{}");
  script({ ...eleven, engine: "free", freeVoice: "am_adam" });
  assert.equal(run(), "made");
  assert.equal(audio(), "audio free am_adam");
  assert.ok(!existsSync(join(dir, "script.fx.json")), "fx stamp cleared so voice-fx re-processes the new take");
  script(eleven);
  assert.equal(run(), "restored", "back to ElevenLabs: the kept take, no credits");
  assert.equal(audio(), "audio elevenlabs liam");
  script({ ...eleven, engine: "free", freeVoice: "am_adam" });
  assert.equal(run(), "restored");
  assert.deepEqual(calls, ["elevenlabs:liam", "free:am_adam"], "only two real generations");
  assert.equal(readdirSync(join(dir, "takes")).length, 2);
  assert.equal(takeVoice("r", { root, gen, force: true, log: () => {} }).action, "made", "--force always makes a take");
  console.log("voice-take ✓");
} finally {
  rmSync(root, { recursive: true, force: true });
}
