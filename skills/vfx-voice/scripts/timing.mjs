#!/usr/bin/env node
// Word timings for a reel's voice, from one voice file per line. No dependencies.
//   node timing.mjs <reel-folder>
// Reads script.json and, for every line, its voice (work/line-01.wav or .mp3) and timings (work/line-01.json, from
// ElevenLabs /with-timestamps or whisper-cli -ml 1 -sow -oj). Writes voice/words.json and work/voice.filter, which
// joins the lines (ffmpeg 7 or newer, run from the reel folder):
//   ffmpeg -y -/filter_complex work/voice.filter -map "[voice]" voice/voice.wav
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const r3 = (n) => Math.round(n * 1000) / 1000;

/** One line's words in its own file's time: from ElevenLabs /with-timestamps (seconds per character)
 *  or from whisper-cli -ml 1 -sow -oj (milliseconds per word). */
export function wordsOf(json) {
  if (json.transcription) {
    return json.transcription.map((s) => ({ word: s.text.trim(), start: s.offsets.from / 1000, end: s.offsets.to / 1000 }))
      .filter((w) => w.word).map((w) => ({ ...w, start: r3(w.start), end: r3(w.end) }));
  }
  const al = json.alignment || json.normalized_alignment;
  const words = []; let cur = null;
  al.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { cur = null; return; }
    const s = al.character_start_times_seconds[i], e = al.character_end_times_seconds[i];
    if (!cur) words.push((cur = { word: ch, start: s, end: e }));
    else { cur.word += ch; cur.end = e; }
  });
  return words.map((w) => ({ ...w, start: r3(w.start), end: r3(w.end) }));
}

const LEAD = 0.05, TAIL = 0.08, GAP = 0.12;
const letters = (w) => w.replace(/[^\p{L}\p{N}]/gu, "").length || 1;

/** Puts each line's voice file on one timeline. `voices[i]` = { words, file?, duration? } for script line i, in that
 *  file's time (file defaults to work/line-01.wav …; duration, when known, is where the cut must stop). Returns the lines with their words in reel time (the script's own words),
 *  the length, and an ffmpeg filter that cuts each line at the exact sample and pads it to its exact length. */
export function assemble(script, voices) {
  let at = 0;
  const lines = [], parts = [], heard = [];
  const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  script.lines.forEach((line, i) => {
    const v = voices[i], nn = String(i + 1).padStart(2, "0");
    if (!v?.words?.length) throw new Error(`line ${i + 1} has no spoken words in its voice file: "${line.text}"`);
    // whisper can stretch the last word past the end of the sound: never cut past the file's real end
    const first = v.words[0].start, last = Math.min(v.words[v.words.length - 1].end, v.duration ?? Infinity);
    const from = Math.max(0, r3(first - LEAD)), to = r3(Math.min(last + TAIL, v.duration ?? Infinity));
    const shift = at - from;
    const said = line.text.split(/\s+/).filter(Boolean);
    const voice = v.words.map((w) => w.word).join(" ");
    if (plain(voice) !== plain(line.text)) heard.push({ line: i + 1, script: line.text, heard: voice });
    let words;
    if (said.length === v.words.length) words = said.map((word, k) => ({ word, start: r3(Math.min(v.words[k].start, last) + shift), end: r3(Math.min(v.words[k].end, last) + shift) }));
    else {
      // the voice heard other words (a number said out loud): share the line's time out by letters
      const total = said.reduce((n, w) => n + letters(w), 0);
      let t = first + shift, done = 0;
      words = said.map((word) => {
        const start = t; done += letters(word); t = first + shift + ((last - first) * done) / total;
        return { word, start: r3(start), end: r3(t) };
      });
    }
    lines.push({ text: line.text, start: words[0].start, end: words[words.length - 1].end, words });
    const length = r3(to - from + (i < script.lines.length - 1 ? line.pause ?? GAP : 0));
    parts.push(`amovie=${v.file || `work/line-${nn}.wav`},aresample=44100,atrim=${from}:${to},asetpts=PTS-STARTPTS,apad=whole_dur=${length}[l${i + 1}];`);
    at = r3(at + length);
  });
  const all = script.lines.map((_, i) => `[l${i + 1}]`).join("");
  parts.push(`${all}concat=n=${script.lines.length}:v=0:a=1,aformat=sample_fmts=s16:channel_layouts=mono[voice]`);
  return { duration: at, lines, filter: parts.join("\n") + "\n", heard };
}

/** Length in seconds of a PCM .wav file, from its header (ffmpeg may put a LIST chunk before the data). */
function wavSeconds(file) {
  const b = readFileSync(file);
  let rate = 0;
  for (let i = 12; i + 8 <= b.length; i += 8 + b.readUInt32LE(i + 4) + (b.readUInt32LE(i + 4) % 2)) {
    const id = b.toString("latin1", i, i + 4), size = b.readUInt32LE(i + 4);
    if (id === "fmt ") rate = b.readUInt32LE(i + 8 + 8);
    if (id === "data") return rate ? Math.min(size, b.length - i - 8) / rate : undefined;
  }
  return undefined;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const reel = process.argv[2];
  if (!reel) { console.error("usage: node timing.mjs <reel-folder>"); process.exit(2); }
  try {
    const script = JSON.parse(readFileSync(join(reel, "script.json"), "utf8"));
    const voices = script.lines.map((_, i) => {
      const name = `work/line-${String(i + 1).padStart(2, "0")}`;
      if (!existsSync(join(reel, `${name}.json`))) throw new Error(`no timings for line ${i + 1}: ${name}.json`);
      const file = existsSync(join(reel, `${name}.wav`)) ? `${name}.wav` : `${name}.mp3`;
      const duration = file.endsWith(".wav") ? wavSeconds(join(reel, file)) : undefined;   // ElevenLabs' own timings are exact
      return { words: wordsOf(JSON.parse(readFileSync(join(reel, `${name}.json`), "utf8"))), file, duration };
    });
    const { duration, lines, filter, heard } = assemble(script, voices);
    mkdirSync(join(reel, "voice"), { recursive: true });
    writeFileSync(join(reel, "voice", "words.json"), JSON.stringify({ duration, lines }, null, 1));
    writeFileSync(join(reel, "work", "voice.filter"), filter);
    console.log(`voice/words.json: ${lines.length} line${lines.length === 1 ? "" : "s"}, ${duration.toFixed(1)} s`);
    // the voice's words come from listening to it: where they differ, a name or number may be said wrong
    for (const h of heard) console.log(`listen to line ${h.line}: the script says "${h.script}", the voice said "${h.heard}"`);
  } catch (e) { console.error(`timing: ${e.message}`); process.exit(1); }
}
