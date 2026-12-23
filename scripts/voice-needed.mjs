#!/usr/bin/env node
// Does this reel need a NEW voice take (ElevenLabs or the free voice)? Only when the spoken words or the voice/model changed — a card, colour,
// sticker, timing or sound change never does (those just rebuild, free).
//   node scripts/voice-needed.mjs <project>    # exit 0 = make a new voice, exit 1 = the current voice is still right
// Compares the text build.mjs actually voices ("auto" CTA resolved — the raw "auto" never matches what was said)
// with input/<p>/voice/script.words.json, which voice.sh writes with the text, voice id and model of the last take.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const same = (a, b) => String(a ?? "").replace(/\s+/g, " ").trim() === String(b ?? "").replace(/\s+/g, " ").trim();

/** Which voice this reel wants: script.json "voice" → { engine, voice, model }. No engine = ElevenLabs (the default). */
export function wantedVoice(v = {}) {
  if (v.engine === "free") return { engine: "free", voice: v.freeVoice || "am_michael", model: "kokoro-v1.0" };
  return { engine: "elevenlabs", voice: v.id, model: v.model };
}

/** A project's voice settings and the file they live in: a reel's script.json, or a long-form's longform.json. */
export function voiceSettings(hf) {
  const file = ["script.json", "longform.json"].find((f) => existsSync(join(hf, f))) || "script.json";
  return { file, voice: existsSync(join(hf, file)) ? JSON.parse(readFileSync(join(hf, file), "utf8")).voice || {} : {} };
}

/** { needed, reason } for one project (root = the vfx folder). */
export function voiceNeeded(project, root = ROOT) {
  const hf = join(root, "hyperframes", project), voice = join(root, "input", project, "voice");
  const read = (f) => JSON.parse(readFileSync(f, "utf8"));
  if (!existsSync(join(voice, "script.mp3")) && !existsSync(join(voice, "script.raw.mp3"))) return { needed: true, reason: "no voice yet" };
  if (!existsSync(join(voice, "script.words.json"))) return { needed: true, reason: "no word timings for the current voice" };
  const words = read(join(voice, "script.words.json"));
  const settings = voiceSettings(hf), want = wantedVoice(settings.voice);
  if (want.engine !== (words.engine || "elevenlabs")) return { needed: true, reason: `the voice engine changed to ${want.engine}` };
  if (want.voice && words.voice && want.voice !== words.voice) return { needed: true, reason: `the voice changed in ${settings.file}` };
  if (want.model && words.model && want.model !== words.model) return { needed: true, reason: `the voice model changed in ${settings.file}` };
  const text = execFileSync("node", [join(hf, "build.mjs"), "--print-text"], { cwd: hf, encoding: "utf8" });
  if (!same(text, words.text)) return { needed: true, reason: "the spoken words changed" };
  return { needed: false, reason: "same words, same voice" };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const p = process.argv[2];
  if (!p) { console.log("usage: voice-needed.mjs <project>   (exit 0 = new voice needed, 1 = keep the current one)"); process.exit(2); }
  const r = voiceNeeded(p);
  console.log(r.needed ? `▸ new voice needed: ${r.reason}` : `✓ voice kept: ${r.reason} — no credits used`);
  process.exit(r.needed ? 0 : 1);
}
