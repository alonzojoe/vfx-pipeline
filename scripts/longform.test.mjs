// node scripts/longform.test.mjs — self-check for long-forms made from finished reels, on tiny made-up reels
import assert from "node:assert/strict";
import { chapterEnd, timeline } from "./longform.mjs";

// A reel: 3 lines, the last one the call ("auto" in script.json, resolved in the voice take to "Follow for more!").
// The builder cut the take into two voice clips and moved the second one 0.2 s earlier on the reel's clock.
const script = { lines: [{ text: "Venom is injected." }, { text: "Poison is swallowed." }, { text: "auto", cta: true }] };
const take = { words: [
  { word: "Venom", start: 0.1, end: 0.4 }, { word: "is", start: 0.45, end: 0.55 }, { word: "injected.", start: 0.6, end: 1.1 },
  { word: "Poison", start: 1.8, end: 2.1 }, { word: "is", start: 2.15, end: 2.25 }, { word: "swallowed.", start: 2.3, end: 2.9 },
  { word: "Follow", start: 3.4, end: 3.7 }, { word: "for", start: 3.75, end: 3.85 }, { word: "more!", start: 3.9, end: 4.3 },
] };
const html = `<div id="root" data-composition-id="main" data-start="0" data-duration="5.5" data-width="1080" data-height="1920">
  <audio id="voice-1" src="assets/voice/script.mp3" data-start="0" data-media-start="0" data-duration="1.2" data-volume="1"></audio>
  <audio id="voice-2" src="assets/voice/script.mp3" data-start="1.5" data-media-start="1.7" data-duration="2.8" data-volume="1"></audio>
</div>`;

// the call's first word, "Follow", is at 3.4 s in the take = 1.7 s into clip 2 = 1.5 + 1.7 = 3.2 s on the reel;
// the chapter stops a moment before it
assert.equal(chapterEnd({ html, script, take }), 3.05);
// a reel without a call plays to its end
assert.equal(chapterEnd({ html, script: { lines: script.lines.slice(0, 2) }, take: { words: take.words.slice(0, 6) } }), 5.5);

// The timeline: intro card, then for each chapter its title card and the reel, then the outro.
// 4 s intro, 2.5 s cards, chapters of 40.5 s and 70.25 s, 5 s outro.
const t = timeline({ chapters: [{ title: "Venom vs Poison", dur: 40.5 }, { title: "Lava vs Magma", dur: 70.25 }],
  intro: 4, bridges: [2.5, 2.5], outro: 5 });
assert.deepEqual(t.parts.map((p) => [p.kind, p.chapter ?? null, p.start, p.end]), [
  ["intro", null, 0, 4],
  ["card", 0, 4, 6.5], ["chapter", 0, 6.5, 47],
  ["card", 1, 47, 49.5], ["chapter", 1, 49.5, 119.75],
  ["outro", null, 119.75, 124.75],
]);
assert.equal(t.total, 124.75);
// YouTube's chapter list: the first at 0:00 (the intro belongs to it), the others at their title card
assert.equal(t.list, "0:00 Venom vs Poison\n0:47 Lava vs Magma\n");
// past an hour the times get hours
assert.match(timeline({ chapters: [{ title: "A", dur: 3600 }, { title: "B", dur: 10 }], intro: 0, bridges: [0, 0], outro: 0 }).list, /^0:00 A\n1:00:00 B\n$/);

console.log("longform ✓");
