// node scripts/longform.test.mjs — self-check for long-forms made from finished reels, on tiny made-up reels
import assert from "node:assert/strict";
import { chapterCuts, chapterEnd, checks, page, spoken, spokenText, timeline } from "./longform.mjs";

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

// A call in the middle of a reel ("Tap like if that surprised you!", a ctaChip line) is cut out of its chapter too:
// from a moment before its first word to a moment before the next line's. "Poison" (take 1.8) is at 1.6 on the reel.
const mid = { lines: [{ text: "Venom is injected." }, { text: "Poison is swallowed.", ctaChip: "like" }, { text: "Follow for more!" }] };
assert.deepEqual(chapterCuts({ html, script: mid, take }), [[0, 1.45], [3.05, 5.5]]);
// with the closing call after it, nothing is left between the two cuts
assert.deepEqual(chapterCuts({ html, script: { lines: [mid.lines[0], mid.lines[1], { text: "auto", cta: true }] }, take }), [[0, 1.45]]);
assert.deepEqual(chapterCuts({ html, script, take }), [[0, 3.05]]);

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
// a chapter with a mid-reel call cut out plays as two clips of its reel, back to back
const { html: cut } = page({ title: "Two", chapters: [chapters[0], { ...chapters[1], cuts: [[0, 30], [31, 71.25]] }], t, brand });
assert.match(cut, /<video id="chapter-2" [^>]*data-start="49.5" data-media-start="0" data-duration="30"/);
assert.match(cut, /<video id="chapter-2-2" [^>]*data-start="79.5" data-media-start="31" data-duration="40.25"/);
// the cover shows every chapter's own first frame (a reel's frame 0 is its cover) in a row under the title
assert.match(lf, /id="intro" [\s\S]*<img id="cover-1" src="assets\/chapters\/venom-poison.jpg"[\s\S]*<img id="cover-2" src="assets\/chapters\/lava-magma.jpg"/);
// beside the reel: which chapter of how many, its comparisons and its facts
assert.match(lf, /Chapter 1 of 2/);
assert.match(lf, /Venom <i>vs<\/i> Poison/);
assert.match(lf, /1 golden frog<\/b>enough for 10/);
// one paused timeline, registered for HyperFrames
assert.match(lf, /window\.__timelines\["main"\] = tl/);

// The new lines: said in this order, one take; each becomes a clip of that take on its card
const lines = { intro: "Two mix-ups today.", bridges: ["Chapter one: venom."], creator: "My take: read the label.", outro: "Follow for more!" };
assert.equal(spokenText(lines), "Two mix-ups today. Chapter one: venom. My take: read the label. Follow for more!");
const lfTake = { words: [
  { word: "Two", start: 0.1, end: 0.3 }, { word: "mix-ups", start: 0.35, end: 0.7 }, { word: "today.", start: 0.75, end: 1.1 },
  { word: "Chapter", start: 1.6, end: 1.9 }, { word: "one:", start: 1.95, end: 2.2 }, { word: "venom.", start: 2.3, end: 2.8 },
  { word: "My", start: 3.4, end: 3.55 }, { word: "take:", start: 3.6, end: 3.9 }, { word: "read", start: 4.2, end: 4.4 },
  { word: "the", start: 4.45, end: 4.55 }, { word: "label.", start: 4.6, end: 5 },
  { word: "Follow", start: 5.5, end: 5.8 }, { word: "for", start: 5.85, end: 5.95 }, { word: "more!", start: 6, end: 6.4 },
] };
const said = spoken(lines, lfTake);
// a clip runs from just before its first word (0.05 s) to just after its last (0.1 s); its card adds 0.2 s before, 0.3 s after
assert.deepEqual({ ...said.intro, words: said.intro.words.slice(0, 1) }, { from: 0.05, dur: 1.15, card: 1.65, words: [{ word: "Two", start: 0.05, end: 0.25 }] });
assert.deepEqual([said.bridges[0].from, said.bridges[0].dur, said.bridges[0].card], [1.55, 1.35, 1.85]);
// the creator's take and the last line are one clip on the outro card, with the take's own pause between them
assert.deepEqual([said.outro.from, said.outro.dur, said.outro.card, said.outro.words.length], [3.35, 3.15, 3.65, 8]);
// without a take, nothing is said and the cards keep their fixed lengths
assert.equal(spoken(lines, null), null);
// on the page: the card's clip of the take, starting 0.2 s into the card, and its captions on the words
const voiced = timeline({ chapters: [chapters[0]], intro: said.intro.card, bridges: [said.bridges[0].card], outro: said.outro.card });
const { html: vp } = page({ title: "Two", chapters: [chapters[0]], t: voiced, brand, said });
assert.match(vp, /<audio id="say-intro" src="assets\/voice\/script.mp3" data-start="0.2" data-media-start="0.05" data-duration="1.15"/);
assert.match(vp, /<audio id="say-outro" [^>]*data-start="44.2"/);   // the outro card starts at 1.65 + 1.85 + 40.5 = 44, its line 0.2 s in
assert.match(vp, /class="clip caption" data-start="0.25" [^>]*>Two mix-ups today\.</);
// the outro shows the creator's take as a tile, not only says it
const { html: withTake } = page({ title: "Two", chapters: [chapters[0]], t: voiced, brand, said, creator: "My take: read the label." });
assert.match(withTake, /<p class="num">My take<\/p><p class="take">read the label\.<\/p>/);
assert.doesNotMatch(vp, /class="take"/);
const vids = [...vp.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(vids).size, vids.length, "every id is unique with the voice too");

// The review's long-form rules: YouTube shows chapters only when the list starts at 0:00, has 3 or more, each ≥ 10 s
const level = (r, rule) => r.filter((o) => o.rule === rule).map((o) => o.level);
const good = { lf: { chapters: [{}, {}, {}, {}], lines: { creator: "My take: count the legs." } }, list: "0:00 A\n0:50 B\n1:40 C\n2:30 D\n", total: 200, missing: [] };
assert.ok(checks(good).every((o) => o.level === "ok"), JSON.stringify(checks(good)));
assert.match(checks({ ...good, list: "0:00 A\n0:50 B\n", lf: { ...good.lf, chapters: [{}, {}] } }).find((o) => o.rule === "chapters").msg, /at least 3/);
assert.match(checks({ ...good, list: "0:05 A\n0:50 B\n1:40 C\n" }).find((o) => o.rule === "chapters").msg, /0:00/);
assert.match(checks({ ...good, list: "0:00 A\n0:50 B\n0:55 C\n" }).find((o) => o.rule === "chapters").msg, /B is 5 s/);
assert.match(checks({ ...good, list: "0:00 A\n0:50 B\n3:15 C\n" }).find((o) => o.rule === "chapters").msg, /C is 5 s/);   // the last one runs to the end (200 s)
assert.deepEqual(level(checks({ ...good, list: "0:00 A\n0:50 B\n0:55 C\n" }), "chapters"), ["fail"]);
// every chapter's reel finished; the creator's own line there and not a draft
assert.deepEqual(level(checks({ ...good, missing: ["lava-magma"] }), "finished"), ["fail"]);
assert.deepEqual(level(checks({ ...good, lf: { ...good.lf, lines: { creator: "" } } }), "perspective"), ["fail"]);
assert.deepEqual(level(checks({ ...good, lf: { ...good.lf, lines: { creator: "My take: x.", creatorDraft: true } } }), "perspective"), ["fail"]);
// 4 to 6 chapters is the shape; fewer or more only warns
assert.deepEqual(level(checks({ ...good, lf: { ...good.lf, chapters: [{}, {}, {}] }, list: "0:00 A\n0:50 B\n1:40 C\n" }), "length"), ["warn"]);

console.log("longform ✓");
