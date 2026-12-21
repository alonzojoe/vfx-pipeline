// Run: node scripts/vfx-voice-timing.test.mjs  — the word-timing script bundled with skills/vfx-voice
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assemble, wordsOf } from "../skills/vfx-voice/scripts/timing.mjs";

// whisper-cli -ml 1 -sow -oj, trimmed from a real run on a Kokoro line (milliseconds, an empty first segment)
const whisper = { transcription: [
  { text: "", offsets: { from: 0, to: 70 } },
  { text: " A", offsets: { from: 70, to: 110 } },
  { text: " rattlesnake", offsets: { from: 110, to: 950 } },
  { text: " can", offsets: { from: 950, to: 1170 } },
] };
// ElevenLabs /with-timestamps: one entry per character, in seconds
const chars = [..."A rattlesnake can"];
const at = [0.07, 0.11, 0.11, 0.17, 0.23, 0.29, 0.35, 0.41, 0.47, 0.53, 0.59, 0.65, 0.71, 0.95, 0.95, 1.03, 1.11];
const eleven = { audio_base64: "…", alignment: { characters: chars, character_start_times_seconds: at,
  character_end_times_seconds: at.map((t, i) => (i < at.length - 1 ? at[i + 1] : 1.17)) } };

const want = [{ word: "A", start: 0.07, end: 0.11 }, { word: "rattlesnake", start: 0.11, end: 0.95 }, { word: "can", start: 0.95, end: 1.17 }];
assert.deepEqual(wordsOf(whisper), want);
assert.deepEqual(wordsOf(eleven), want);

// three lines on one timeline: each cut 0.05 s before its first word and 0.08 s after its last, 0.12 s between lines,
// a line's "pause" instead when it has one. Captions keep the script's own words; when the voice's words don't match
// them one for one, the line's time is shared out by letters. Worked out by hand.
const script = { lines: [
  { text: "This is venom." },
  { text: "What's the difference?", pause: 0.3 },
  { text: "About 100 milligrams!" },
] };
const w = (word, start, end) => ({ word, start, end });
const got = assemble(script, [
  { words: [w("This", 0.1, 0.25), w("is", 0.25, 0.35), w("venom.", 0.35, 0.8)] },
  { words: [w("What's", 0.2, 0.45), w("the", 0.45, 0.55), w("difference?", 0.55, 1.1)], file: "work/line-02.mp3" },
  { words: [w("About", 0.05, 0.3), w("one", 0.3, 0.45), w("hundred", 0.45, 0.7), w("milligrams.", 0.7, 1.3)] },
]);
assert.deepEqual(got.lines, [
  { text: "This is venom.", start: 0.05, end: 0.75, words: [w("This", 0.05, 0.2), w("is", 0.2, 0.3), w("venom.", 0.3, 0.75)] },
  { text: "What's the difference?", start: 1, end: 1.9, words: [w("What's", 1, 1.25), w("the", 1.25, 1.35), w("difference?", 1.35, 1.9)] },
  { text: "About 100 milligrams!", start: 2.33, end: 3.58, words: [w("About", 2.33, 2.677), w("100", 2.677, 2.886), w("milligrams!", 2.886, 3.58)] },
]);
assert.equal(got.duration, 3.66);
// lines where the voice's words differ from the script are named, to listen to (a name said wrong, a number read out)
assert.deepEqual(got.heard, [{ line: 3, script: "About 100 milligrams!", heard: "About one hundred milligrams." }]);
// cut at the exact sample and padded to the exact length, so a file that ends early never shifts the lines after it
assert.equal(got.filter, `amovie=work/line-01.wav,aresample=44100,atrim=0.05:0.88,asetpts=PTS-STARTPTS,apad=whole_dur=0.95[l1];
amovie=work/line-02.mp3,aresample=44100,atrim=0.15:1.18,asetpts=PTS-STARTPTS,apad=whole_dur=1.33[l2];
amovie=work/line-03.wav,aresample=44100,atrim=0:1.38,asetpts=PTS-STARTPTS,apad=whole_dur=1.38[l3];
[l1][l2][l3]concat=n=3:v=0:a=1,aformat=sample_fmts=s16:channel_layouts=mono[voice]
`);

// a line the voice has no words for is named, so it can be spoken again
assert.throws(() => assemble(script, [{ duration: 1, words: [] }]), /line 1 .*This is venom\./);

// the command: a reel folder in, voice/words.json and work/voice.filter out (an ElevenLabs line is an .mp3)
const reel = mkdtempSync(join(tmpdir(), "vfx-voice-"));
try {
  mkdirSync(join(reel, "work"));
  writeFileSync(join(reel, "script.json"), JSON.stringify({ lines: [{ text: "A rattlesnake can" }] }));
  writeFileSync(join(reel, "work", "line-01.json"), JSON.stringify(eleven));
  writeFileSync(join(reel, "work", "line-01.mp3"), "");
  let out = execFileSync("node", [new URL("../skills/vfx-voice/scripts/timing.mjs", import.meta.url).pathname, reel], { encoding: "utf8" });
  assert.match(out, /1 line, 1.2 s/);
  assert.doesNotMatch(out, /listen/);
  writeFileSync(join(reel, "script.json"), JSON.stringify({ lines: [{ text: "A rattlesnake can't" }] }));
  out = execFileSync("node", [new URL("../skills/vfx-voice/scripts/timing.mjs", import.meta.url).pathname, reel], { encoding: "utf8" });
  assert.match(out, /listen to line 1: the script says "A rattlesnake can't", the voice said "A rattlesnake can"/);
  writeFileSync(join(reel, "script.json"), JSON.stringify({ lines: [{ text: "A rattlesnake can" }] }));
  execFileSync("node", [new URL("../skills/vfx-voice/scripts/timing.mjs", import.meta.url).pathname, reel], { encoding: "utf8" });
  const words = JSON.parse(readFileSync(join(reel, "voice", "words.json"), "utf8"));
  assert.deepEqual(words.lines[0].words.map((x) => x.word), ["A", "rattlesnake", "can"]);
  assert.match(readFileSync(join(reel, "work", "voice.filter"), "utf8"), /^amovie=work\/line-01.mp3,/);

  // whisper often stretches a line's last word past the end of the sound: the cut stops at the file's real end, so no
  // dead air is left behind (a 1.0 s wav, whisper says "can" ends at 1.17 s)
  rmSync(join(reel, "work", "line-01.mp3"));
  writeFileSync(join(reel, "work", "line-01.json"), JSON.stringify(whisper));
  const wav = Buffer.alloc(44 + 2 * 24000);   // 1.0 s of 24 kHz mono 16-bit silence, with the LIST chunk ffmpeg adds
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(48000, 40);
  const list = Buffer.from("LIST\x04\x00\x00\x00INFO", "latin1");
  writeFileSync(join(reel, "work", "line-01.wav"), Buffer.concat([wav.subarray(0, 36), list, wav.subarray(36)]));
  execFileSync("node", [new URL("../skills/vfx-voice/scripts/timing.mjs", import.meta.url).pathname, reel], { encoding: "utf8" });
  const capped = JSON.parse(readFileSync(join(reel, "voice", "words.json"), "utf8"));
  assert.equal(capped.duration, 0.98);   // cut 0.02 → 1.0, not → 1.25
  assert.equal(capped.lines[0].end, 0.98);
  assert.match(readFileSync(join(reel, "work", "voice.filter"), "utf8"), /atrim=0.02:1,/);
} finally { rmSync(reel, { recursive: true, force: true }); }

console.log("vfx-voice timing ✓");
