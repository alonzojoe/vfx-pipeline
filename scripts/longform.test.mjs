// node scripts/longform.test.mjs — self-check for long-forms made from finished reels, on tiny made-up reels
import assert from "node:assert/strict";
import { chapterEnd, page, timeline } from "./longform.mjs";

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

// The page: one 1920×1080 composition; each chapter is its reel's video, with its sound, from its first frame to its cut
const reelCards = { venom: { label: "Venom", color: "red", facts: [["Gets in by", "a bite"]] }, poison: { label: "Poison", color: "green", facts: [["1 golden frog", "enough for 10"]] } };
const chapters = [
  { reel: "venom-poison", title: "Venom vs Poison", dur: 40.5, cards: reelCards, pairs: { p1: { left: "venom", right: "poison" } } },
  { reel: "lava-magma", title: "Lava vs Magma", dur: 70.25, cards: {}, pairs: {} },
];
const brand = { parts: [["@knowledgeby", "ink"], ["joe", "hot"]], colors: { hot: "#ff4d2e", ink: "#161616" } };
const { html: lf } = page({ title: "Nature's mix-ups", chapters, t, brand, background: "bg1.jpg" });
assert.match(lf, /data-composition-id="main" data-start="0" data-duration="124.75" data-width="1920" data-height="1080"/);
const ids = [...lf.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, "every id is unique");
assert.match(lf, /<video id="chapter-1" class="clip reel" src="assets\/chapters\/venom-poison.mp4" data-start="6.5" data-media-start="0" data-duration="40.5" data-has-audio="true"/);
assert.match(lf, /<video id="chapter-2" [^>]*data-start="49.5" data-media-start="0" data-duration="70.25" data-has-audio="true"/);
// frame 0 is the cover: the title is on screen from 0; the handle stays from 0 to the end
assert.match(lf, /id="intro" class="clip card" data-start="0" data-duration="4"[^>]*>[\s\S]*Nature's mix-ups/);
assert.match(lf, /id="handle" class="clip handle" data-start="0" data-duration="124.75"/);
// beside the reel: which chapter of how many, its comparisons and its facts
assert.match(lf, /Chapter 1 of 2/);
assert.match(lf, /Venom <i>vs<\/i> Poison/);
assert.match(lf, /1 golden frog<\/b>enough for 10/);
// one paused timeline, registered for HyperFrames
assert.match(lf, /window\.__timelines\["main"\] = tl/);

console.log("longform ✓");
