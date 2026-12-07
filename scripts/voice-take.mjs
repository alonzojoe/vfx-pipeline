#!/usr/bin/env node
// Makes sure a reel has the voice take its script.json asks for — ElevenLabs (default) or the free voice.
//   node scripts/voice-take.mjs <project>           # new take only when the words, engine or voice changed
//   node scripts/voice-take.mjs <project> --force   # always a new take (ElevenLabs costs credits)
// Every take is kept in input/<p>/voice/takes/<key>/ (key = engine + voice + model + words), so switching
// ElevenLabs → free → ElevenLabs brings the old take back for free. After this: voice-fx.mjs, then build.mjs.
// Exit 3 = the free voice isn't installed (scripts/setup-free-voice.sh).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { voiceNeeded, wantedVoice } from "./voice-needed.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const norm = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
export const takeKey = ({ engine, voice, model }, text) =>
  createHash("sha1").update([engine || "elevenlabs", voice || "", model || "", norm(text)].join("|")).digest("hex").slice(0, 12);

export const FREE_PYTHON = (root) => join(root, "tools/free-voice/.venv/bin/python");
export const freeVoiceInstalled = (root = ROOT) =>
  existsSync(FREE_PYTHON(root)) && existsSync(join(root, "tools/free-voice/models/kokoro-v1.0.onnx"));

/** The real generators: write input/<p>/voice/script.mp3 + script.words.json from input/<p>/script.txt. */
function generate({ root, project, want, v, textFile, dir }) {
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (want.engine === "free") {
    run(FREE_PYTHON(root), [join(root, "scripts/free-voice.py"), "--text", textFile, "--out", dir, "--voice", want.voice,
      "--speed", String(v.speed ?? 1.08)]);
  } else {
    const opt = (k, val) => (val === undefined ? [] : [`--${k}`, String(val)]);
    run(join(root, "scripts/voice.sh"), [project, "-f", textFile, "--name", "script", ...opt("voice", v.id), ...opt("model", v.model),
      ...opt("stability", v.stability), ...opt("similarity", v.similarity), ...opt("style", v.style), ...opt("speed", v.speed)]);
  }
}

/** → { action: "kept" | "restored" | "made", engine, voice } */
export function takeVoice(project, { root = ROOT, force = false, gen = generate, log = console.log } = {}) {
  const hf = join(root, "hyperframes", project), dir = join(root, "input", project, "voice"), takes = join(dir, "takes");
  const v = JSON.parse(readFileSync(join(hf, "script.json"), "utf8")).voice || {};
  const want = wantedVoice(v);
  const label = want.engine === "free" ? `free voice (${want.voice})` : "ElevenLabs";
  const need = voiceNeeded(project, root);
  if (!force && !need.needed) { log(`✓ voice kept: ${need.reason} — no credits used`); return { action: "kept", ...want }; }

  // checked before anything is touched, so a missing install never costs the current take
  if (want.engine === "free" && gen === generate && !freeVoiceInstalled(root)) {
    const e = new Error("the free voice isn't installed — run scripts/setup-free-voice.sh once (or Install in vfx Studio)");
    e.code = 3; throw e;
  }
  const text = execFileSync("node", [join(hf, "build.mjs"), "--print-text"], { cwd: hf, encoding: "utf8" });
  const textFile = join(root, "input", project, "script.txt");
  mkdirSync(dir, { recursive: true });
  writeFileSync(textFile, text);
  const files = { raw: join(dir, "script.raw.mp3"), mp3: join(dir, "script.mp3"), words: join(dir, "script.words.json"), fx: join(dir, "script.fx.json") };

  // keep the current take (its raw, un-enhanced audio) so switching back later costs nothing
  if (existsSync(files.words) && (existsSync(files.raw) || existsSync(files.mp3))) {
    const w = JSON.parse(readFileSync(files.words, "utf8"));
    const old = join(takes, takeKey({ engine: w.engine, voice: w.voice, model: w.model }, w.text));
    if (!existsSync(join(old, "script.words.json"))) {
      mkdirSync(old, { recursive: true });
      copyFileSync(existsSync(files.raw) ? files.raw : files.mp3, join(old, "script.mp3"));
      copyFileSync(files.words, join(old, "script.words.json"));
    }
  }
  for (const f of Object.values(files)) rmSync(f, { force: true }); // a fresh take: voice-fx treats script.mp3 as raw

  const kept = join(takes, takeKey(want, text));
  if (!force && existsSync(join(kept, "script.words.json"))) {
    copyFileSync(join(kept, "script.mp3"), files.mp3);
    copyFileSync(join(kept, "script.words.json"), files.words);
    log(`✓ voice: ${label} take brought back from takes/ — no credits used`);
    return { action: "restored", ...want };
  }
  log(`▸ new voice take with ${label}: ${need.needed ? need.reason : "forced"}`);
  gen({ root, project, want, v, textFile, dir });
  if (!existsSync(files.mp3) || !existsSync(files.words)) throw new Error("the voice generator made no script.mp3 / script.words.json");
  // stamp the engine on the timings (voice.mjs predates engines) and keep a copy of the new take
  const w = JSON.parse(readFileSync(files.words, "utf8"));
  if (!w.engine) { w.engine = want.engine; writeFileSync(files.words, JSON.stringify(w, null, 2) + "\n"); }
  mkdirSync(kept, { recursive: true });
  copyFileSync(files.mp3, join(kept, "script.mp3"));
  copyFileSync(files.words, join(kept, "script.words.json"));
  return { action: "made", ...want };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const p = process.argv[2];
  if (!p || p.startsWith("-")) { console.log("usage: voice-take.mjs <project> [--force]"); process.exit(2); }
  try {
    takeVoice(p, { force: process.argv.includes("--force") });
  } catch (e) {
    console.error(`✗ voice: ${e.message}`);
    process.exit(e.code === 3 ? 3 : 1);
  }
}
