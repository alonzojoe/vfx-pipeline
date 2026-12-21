// Run: node scripts/vfx-scenes-scene.test.mjs  — the scene builder bundled with skills/vfx-scenes
import assert from "node:assert/strict";
import { scene } from "../skills/vfx-scenes/scripts/scene.mjs";

// a small reel: hook, one comparison with a fact said later, the creator's line, the call; every line 1 s long
const script = {
  hook: "Venom or *poison*?",
  cards: { venom: { label: "Venom", big: "🐍", facts: [["Gets in by", "a bite"]] }, poison: { label: "Poison", big: "🐸", facts: [["Dart frog", "≈ 1 mg"]] } },
  pairs: [["venom", "poison"]],
  lines: [
    { text: "Venom or poison?" },
    { text: "This is venom.", pair: 0, show: "venom" },
    { text: "This is poison.", pair: 0, show: "poison" },
    { text: "What's the difference?", pair: 0, question: true },
    { text: "One dart frog carries about one milligram.", pair: 0, focus: "poison", fact: "Dart frog" },
    { text: "My trick? If it bit you, it's venom.", creator: true },
    { text: "Follow for more!", cta: "follow" },
  ],
};
const words = { duration: 7, lines: script.lines.map((l, i) => {
  const ws = l.text.split(" ");
  return { text: l.text, start: i, end: i + 0.9, words: ws.map((word, k) => ({ word, start: i + (0.9 * k) / ws.length, end: i + (0.9 * (k + 1)) / ws.length })) };
}) };
const creator = { handle: [["@knowledgeby", "#161616"], ["joe", "#ff4d2e"]], avatarDir: "assets/avatar" };
const { html, cues, duration, avatars } = scene({ script, words, creator, avatars: ["smile.png", "point-right.png", "thinking.png"] });
const clip = (id) => {
  const m = html.match(new RegExp(`id="${id}"[^>]*data-start="([\\d.]+)" data-duration="([\\d.]+)"`));
  return m && { start: +m[1], end: Math.round((+m[1] + +m[2]) * 1000) / 1000 };
};

// frame 0 is the cover: the hook, the avatar and the handle are all there; the reel ends 1 s after the voice
assert.equal(duration, 8);
assert.deepEqual(clip("hook"), { start: 0, end: 1 });
assert.equal(clip("avatar-0").start, 0);
assert.deepEqual(clip("handle"), { start: 0, end: 8 });
assert.match(html, /<span style="color:#ff4d2e">poison<\/span>/);
// the cover shows a card's drawn art when it has one, its symbol otherwise
const withArt = scene({ script: { ...script, cards: { ...script.cards, venom: { ...script.cards.venom, art: "<svg id='snake-art'></svg>" } } }, words, creator });
assert.match(withArt.html.match(/<div id="hook"[\s\S]*?<\/div><\/div>/)[0], /snake-art[\s\S]*🐸/);

// a card comes in on the line that names it and stays until the comparison is over
assert.deepEqual(clip("card-0-venom"), { start: 1, end: 5 });
assert.deepEqual(clip("card-0-poison"), { start: 2, end: 5 });
// a fact said later shows an orange "?" until its line; the arrow and the pointing avatar go to the card explained
assert.match(html, /id="card-0-poison-v0" class="fv" style="opacity:0">≈ 1 mg<\/span><span id="card-0-poison-q0" class="fq">\?<\/span>/);
assert.doesNotMatch(html, /card-0-venom-q0/);
// …even when the line names the fact without pointing at its card
const noFocus = scene({ script: { ...script, lines: script.lines.map((l) => (l.fact ? { ...l, focus: undefined } : l)) }, words, creator });
assert.match(noFocus.html, /id="card-0-poison-q0" class="fq">\?</);
assert.ok(noFocus.cues.some((c) => c.kind === "fact"));
// a fact both cards list waits only on the card the line points at
const shared = scene({ script: { ...script, lines: script.lines.map((l) => (l.fact ? { ...l, fact: "Gets in by", focus: "poison" } : l)),
  cards: { ...script.cards, poison: { ...script.cards.poison, facts: [["Gets in by", "touch"]] } } }, words, creator });
assert.match(shared.html, /card-0-poison-q0/);
assert.doesNotMatch(shared.html, /card-0-venom-q0/);
assert.deepEqual(clip("arrow-4"), { start: 4, end: 4.7 });   // gone as its cards fly out
assert.match(html, /id="avatar-4" class="clip avatar" src="assets\/avatar\/point-right.png"/);
assert.deepEqual(avatars.sort(), ["point-right.png", "smile.png", "thinking.png"]);

// captions: at most 3 words and 16 letters, a new one after punctuation
const caps = [...html.matchAll(/class="clip caption"[^>]*>([^<]*)</g)].map((m) => m[1]);
assert.ok(caps.every((t) => t.split(" ").length <= 3 && t.length <= 16), caps.join(" | "));
assert.deepEqual(caps.slice(3, 8), ["What's the", "difference?", "One dart frog", "carries about", "one milligram."]);

// every element has its own id (HyperFrames skips media that share one); the sounds get their cues
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length);
assert.deepEqual([...new Set(cues.map((c) => c.kind))].sort(), ["arrow", "card", "cta", "end", "fact", "land", "question", "swap", "tip"]);

// a voice made for another version of the script is caught
assert.throws(() => scene({ script, words: { ...words, lines: words.lines.slice(1) } }), /speak the voice again/);

console.log("vfx-scenes scene ✓");
