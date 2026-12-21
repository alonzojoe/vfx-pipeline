#!/usr/bin/env node
// Sound effects for a vfx reel, made by code (no license needed) or from the creator's own licensed sounds.
//   node sound.mjs kit <family> <folder>    makes a kit: soft | bright | wood | glass (ffmpeg)
//   node sound.mjs place <reel> <kit>       work/cues.json → sound.json, copies the sounds used into assets/sfx/
//   node sound.mjs loud <video>             sets the loudness to -14 LUFS, peaks under -1 dBTP, picture untouched
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const r3 = (n) => Math.round(n * 1000) / 1000;
// which sound each moment gets, and how loud: well under the voice
const CUE = { card: ["pop", 0.45], question: ["wobble", 0.4], arrow: ["swish", 0.3], land: ["tap", 0.35], fact: ["ding", 0.35],
  swap: ["whoosh", 0.4], tip: ["whoosh", 0.45], cta: ["chime", 0.5] };

/** A seeded random 0..1 per (seed, n), so a reel always gets the same mix. */
function rand(seed, n) {
  let h = 2166136261;
  for (const ch of `${seed}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** sound.json entries for a reel's cues: variants rotate (never the same twice in a row), 0–20 ms drift, ±7% level,
 *  a riser that ends as the call starts. `kit` = { cue: [{ file, dur }] }. */
export function place(cues, kit, seed) {
  const out = [], used = {};
  let n = 0;
  for (const c of cues) {
    if (c.kind === "cta" && kit.riser?.length) {
      const v = kit.riser[Math.floor(rand(seed, "riser") * kit.riser.length)];
      out.push({ src: `assets/sfx/${v.file}`, at: r3(Math.max(0, c.at - v.dur)), dur: v.dur, volume: 0.3 });
    }
    const [cue, level] = CUE[c.kind] || [];
    const vs = kit[cue];
    if (!vs?.length) continue;
    const k = used[cue] = ((used[cue] ?? Math.floor(rand(seed, cue) * vs.length) - 1) + 1 + (vs.length > 2 && rand(seed, ++n) < 0.3 ? 1 : 0)) % vs.length;
    const v = vs[k];
    out.push({ src: `assets/sfx/${v.file}`, at: r3(c.at + rand(seed, `d${n}`) * 0.02), dur: v.dur, volume: r3(level * (0.93 + rand(seed, `v${n++}`) * 0.14)) });
  }
  return out;
}

// ---- the kit: every sound drawn with ffmpeg's aevalsrc, three pitches per cue, one timbre per family
const FAMILY = {
  soft: { f: 220, tone: "sin(X)" },
  bright: { f: 330, tone: "(sin(X)+0.35*sin(2*X)+0.2*sin(3*X))" },
  wood: { f: 180, tone: "(sin(X)+0.5*(random(1)*2-1)*exp(-t*80))" },
  glass: { f: 440, tone: "(sin(X)+0.45*sin(2.76*X))" },
};
// each sound: [seconds, (P, F) => expression], where P(freq) is the family's tone at that frequency and F its pitch
const SHAPE = {
  pop: [0.18, (P, F) => `${P(`${F}*(1+1.5*exp(-t*40))`)}*exp(-t*22)`],
  tap: [0.09, (P, F) => `${P(2 * F)}*exp(-t*70)`],
  ding: [0.9, (P, F) => `${P(4 * F)}*exp(-t*6)`],
  chime: [1.1, (P, F) => `(${P(4 * F)}*exp(-t*6)+gte(t,0.13)*${P(5 * F)}*exp(-(t-0.13)*5))*0.7`],
  wobble: [0.45, (P, F) => `${P(`${3 * F}*(1+0.08*sin(2*PI*14*t))`)}*exp(-t*5)`],
  swish: [0.28, () => "(random(2)*2-1)*sin(PI*t/0.28)*0.8"],
  whoosh: [0.5, () => "(random(3)*2-1)*pow(sin(PI*t/0.5),2)"],
  riser: [1.2, (P, F) => `(0.5*${P(`${F}*(1+2*t*t)`)}+0.4*(random(4)*2-1))*t/1.2`],
};
function makeKit(family, dir) {
  const fam = FAMILY[family];
  if (!fam) throw new Error(`unknown family "${family}" (families: ${Object.keys(FAMILY).join(", ")})`);
  mkdirSync(dir, { recursive: true });
  const kit = {};
  for (const [cue, [dur, expr]] of Object.entries(SHAPE)) {
    kit[cue] = [1, 1.12, 0.89].map((pitch, k) => {
      const file = `${cue}-${k + 1}.wav`;
      // noise sounds get the family's colour from the band they keep
      const e = expr((f) => fam.tone.replace(/X/g, `2*PI*t*(${f})`), r3(fam.f * pitch));
      const band = cue === "swish" || cue === "whoosh" || cue === "riser" ? `,highpass=f=${Math.round(300 * pitch)},lowpass=f=${Math.round((family === "soft" ? 2500 : 5000) * pitch)}` : "";
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='${e}':s=44100:d=${dur}`,
        "-af", `afade=t=out:st=${r3(dur * 0.8)}:d=${r3(dur * 0.2)}${band},volume=0.12`, "-ac", "1", join(dir, file)]);
      return { file, dur };
    });
  }
  writeFileSync(join(dir, "kit.json"), JSON.stringify({ family, license: "made by code: no license needed", ...kit }, null, 1));
  return kit;
}

/** The creator's own sounds: files named <cue>-1.wav, <cue>-2.mp3 … in one folder, lengths read with ffprobe. */
function readKit(dir) {
  if (existsSync(join(dir, "kit.json"))) return JSON.parse(readFileSync(join(dir, "kit.json"), "utf8"));
  const kit = {};
  for (const f of readdirSync(dir).filter((x) => /\.(wav|mp3|m4a|ogg)$/i.test(x))) {
    const cue = f.replace(/[-_ ]?\d*\.\w+$/, "");
    const dur = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(dir, f)], { encoding: "utf8" });
    (kit[cue] ||= []).push({ file: f, dur: r3(dur) });
  }
  return kit;
}

// the platforms want peaks at -1 dBTP or lower. The AAC encode lifts sharp clicks by an amount no filter can know
// beforehand, so loudnorm aims at -2, a limiter catches what it lets through, and the encoded file is measured: when
// it still peaks over -1, it is made again from the original, lowered by the difference.
function loud(video) {
  const meter = (file, af) => {
    const out = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", af, "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const block = out.match(/^\{[\s\S]*?^\}/m);   // loudnorm's JSON, with more of ffmpeg's log after it
    if (!block) throw new Error(`couldn't measure the loudness of ${file}`);
    return JSON.parse(block[0]);
  };
  const m = meter(video, "loudnorm=I=-14:TP=-2:LRA=11:print_format=json");
  const tmp = video.replace(/\.mp4$/, ".loud.mp4");
  const encode = (lower) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", video, "-c:v", "copy", "-af",
    `loudnorm=I=-14:TP=-2:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,alimiter=limit=0.708:attack=1:release=50:level=false,volume=${-lower}dB`,
    "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp]);
  encode(0);
  const peak = Number(meter(tmp, "loudnorm=print_format=json").input_tp);
  if (peak > -1.2) encode(Math.round((peak + 1.5) * 10) / 10);
  renameSync(tmp, video);
  return m.input_i;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === "kit" && a && b) { makeKit(a, b); console.log(`kit: ${a} sounds in ${b}`); }
    else if (cmd === "place" && a && b) {
      const kit = readKit(b);
      const sounds = place(JSON.parse(readFileSync(join(a, "work", "cues.json"), "utf8")), kit, basename(realpathSync(a)));
      mkdirSync(join(a, "assets", "sfx"), { recursive: true });
      for (const f of new Set(sounds.map((s) => s.src.replace("assets/sfx/", "")))) copyFileSync(join(b, f), join(a, "assets", "sfx", f));
      writeFileSync(join(a, "sound.json"), JSON.stringify(sounds, null, 1));
      console.log(`sound.json: ${sounds.length} sounds`);
    } else if (cmd === "loud" && a) console.log(`loudness: ${loud(a)} LUFS → -14 LUFS`);
    else { console.error("usage: node sound.mjs kit <family> <folder> | place <reel> <kit> | loud <video>"); process.exit(2); }
  } catch (e) { console.error(`sound: ${e.message}`); process.exit(1); }
}
