// node scripts/voice-needed.test.mjs — a card/sound change keeps the voice; changed words or voice make a new one
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { voiceNeeded } from "./voice-needed.mjs";

const root = mkdtempSync(join(tmpdir(), "voice-needed-"));
const hf = join(root, "hyperframes", "r"), voice = join(root, "input", "r", "voice");
mkdirSync(hf, { recursive: true });
mkdirSync(join(root, "hyperframes", "lf"), { recursive: true });
// a tiny builder: prints the voiced text like build.mjs does ("auto" CTA resolved)
writeFileSync(join(hf, "build.mjs"), `import { readFileSync } from "node:fs";
const s = JSON.parse(readFileSync(new URL("./script.json", import.meta.url), "utf8"));
process.stdout.write(s.lines.map((l) => (l.cta && l.text === "auto" ? "Follow for more!" : l.text)).join(" ") + "\\n");`);
const script = (lines, cards = {}, id = "v1", extra = {}) => writeFileSync(join(hf, "script.json"), JSON.stringify({ voice: { id, model: "m1", ...extra }, cards, lines }));
const lines = [{ text: "This is a lake." }, { text: "How are they different?" }, { text: "auto", cta: true }];

try {
  script(lines);
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "no voice yet" });
  mkdirSync(voice, { recursive: true });
  writeFileSync(join(voice, "script.mp3"), "");
  writeFileSync(join(voice, "script.words.json"), JSON.stringify({ voice: "v1", model: "m1", text: "This is a lake. How are they different? Follow for more!" }));
  assert.equal(voiceNeeded("r", root).needed, false, "same words: the auto CTA is compared as it was voiced");
  script(lines, { lake: { label: "Lake", color: "blue", facts: [["Deep", "yes"]] } });
  assert.equal(voiceNeeded("r", root).needed, false, "a card change never re-voices");
  script([{ text: "This is a pond." }, ...lines.slice(1)]);
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "the spoken words changed" });
  script(lines, {}, "v2");
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "the voice changed in script.json" });
  // the free voice: switching engine needs a take; a free take with the same words and voice is kept
  script(lines, {}, "v1", { engine: "free", freeVoice: "am_adam" });
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "the voice engine changed to free" });
  writeFileSync(join(voice, "script.words.json"), JSON.stringify({ engine: "free", voice: "am_adam", model: "kokoro-v1.0", text: "This is a lake. How are they different? Follow for more!" }));
  assert.equal(voiceNeeded("r", root).needed, false, "same free voice, same words");
  script(lines, {}, "v1", { engine: "free", freeVoice: "am_liam" });
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "the voice changed in script.json" });
  script(lines);
  assert.deepEqual(voiceNeeded("r", root), { needed: true, reason: "the voice engine changed to elevenlabs" });
  // a long-form has no script.json: its voice settings are in longform.json, its builder prints the new lines
  const lf = join(root, "hyperframes", "lf"), lfVoice = join(root, "input", "lf", "voice");
  mkdirSync(lfVoice, { recursive: true });
  writeFileSync(join(lf, "build.mjs"), `process.stdout.write("Three mix-ups today. My take: watch the bite.\\n");`);
  writeFileSync(join(lf, "longform.json"), JSON.stringify({ voice: { engine: "free", freeVoice: "am_adam" }, chapters: [] }));
  writeFileSync(join(lfVoice, "script.mp3"), "");
  writeFileSync(join(lfVoice, "script.words.json"), JSON.stringify({ engine: "free", voice: "am_adam", model: "kokoro-v1.0", text: "Three mix-ups today. My take: watch the bite." }));
  assert.equal(voiceNeeded("lf", root).needed, false, "a long-form's voice is kept when its lines and voice are the same");
  writeFileSync(join(lf, "longform.json"), JSON.stringify({ voice: { engine: "free", freeVoice: "am_liam" }, chapters: [] }));
  assert.deepEqual(voiceNeeded("lf", root), { needed: true, reason: "the voice changed in longform.json" });
  console.log("voice-needed ✓");
} finally {
  rmSync(root, { recursive: true, force: true });
}
