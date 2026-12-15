#!/usr/bin/env node
// Builds index.html for this explainer reel from script.json.
// Timing comes from the ElevenLabs word timings (assets/voice/script.words.json) when present,
// otherwise it's estimated so you can preview before generating the voice.
//   node build.mjs              → writes index.html
//   node build.mjs --print-text → prints the voiceover text (used by make.sh)
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { applyOverrides } from "../../scripts/overrides.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const S = JSON.parse(readFileSync(join(HERE, "script.json"), "utf8"));
const PROJECT = basename(HERE);
let PH = 0; for (const ch of PROJECT) PH = (PH * 31 + ch.charCodeAt(0)) >>> 0;   // stable per-project "random"

// The reel logged right BEFORE this one in TOPICS.md (stable even after newer reels are added)
const TOPICS = join(HERE, "..", "..", "TOPICS.md");
function prevRow() {
  if (!existsSync(TOPICS)) return null;
  const rows = readFileSync(TOPICS, "utf8").split("\n").filter((r) => /^\|\s*\d{4}-/.test(r));
  const own = rows.findIndex((r) => r.includes(`| ${PROJECT} |`));
  return own > 0 ? rows[own - 1] : own === 0 ? null : rows[rows.length - 1] ?? null;
}

// ---------- CTA: randomized per reel — follow or like — never the same type as the previous reel ----------
// script.json: { "text": "auto", "cta": true }  → picks here (or force a type with "ctaType": "like").
// Log the type in TOPICS.md ("cta: like") so the next reel picks the other one; the wording rotates within a type.
// (No "save" CTA any more: follows and likes are what grow the channel.)
const CTA_POOL = {
  follow: [
    "Follow for more quick comparisons!", "Follow for more everyday knowledge!",
    "Follow so you learn something new every day!", "Follow for a new comparison every day!",
  ],
  like: [
    "Like this video if you learned something!", "Hit like if this made sense!",
    "Like this video if one of these surprised you!", "Give this a like if you mixed these up too!",
  ],
};
const CTA_TYPES = Object.keys(CTA_POOL);
const VOICED_TEXT = (() => {
  try { return JSON.parse(readFileSync(join(HERE, "..", "..", "input", PROJECT, "voice", "script.words.json"), "utf8")).text || ""; }
  catch { return ""; }
})();
let CTA_TYPE = null;
S.lines.forEach((l) => {
  if (!l.cta) return;
  const forced = CTA_POOL[l.ctaType] ? l.ctaType : null;
  if (l.text && l.text !== "auto") { CTA_TYPE = forced || (/like/i.test(l.text) ? "like" : "follow"); return; }
  // once voiced, keep the CTA line the voice already says: the pick depends on TOPICS.md, and a newer row there must
  // never change the words (that would re-voice the reel and spend ElevenLabs credits)
  const voiced = VOICED_TEXT.trim();
  const said = CTA_TYPES.flatMap((t) => CTA_POOL[t].map((text) => ({ t, text }))).find((c) => voiced.endsWith(c.text));
  if (said && (!forced || forced === said.t)) { CTA_TYPE = said.t; l.text = said.text; return; }
  const prevType = ((prevRow() || "").match(/cta:\s*(\w+)/) || [])[1];
  let t = forced || CTA_TYPES[PH % CTA_TYPES.length];
  if (!forced && t === prevType) t = CTA_TYPES[(PH + 1) % CTA_TYPES.length];
  CTA_TYPE = t;
  l.text = CTA_POOL[t][(PH >>> 4) % CTA_POOL[t].length];
});
const fullText = S.lines.map((l) => l.text).join(" ");
if (process.argv.includes("--print-text")) { process.stdout.write(fullText + "\n"); process.exit(0); }

const STICKER_DIR = "general/my different reactions";
const STICKER_URL = STICKER_DIR.replace(/ /g, "%20");
const STICKERS = JSON.parse(readFileSync(join(HERE, STICKER_DIR, "stickers.json"), "utf8")).stickers;

// ---------- background: one image from general/background per video ----------
// script.json "background": "auto" (default) picks deterministically from the project name, skipping the background
// the previous video in TOPICS.md used, so consecutive reels never share one. Or set a filename to force it.
const BG_DIR = join(HERE, "general", "background");
const bgFiles = existsSync(BG_DIR) ? readdirSync(BG_DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort() : [];
function pickBackground() {
  const want = S.background ?? "auto";
  if (want && want !== "auto") return bgFiles.includes(want) ? want : (console.warn(`⚠ background "${want}" not in general/background`), null);
  if (!bgFiles.length) return null;
  let pick = bgFiles[PH % bgFiles.length];
  const prevBg = ((prevRow() || "").match(/bg:\s*([^|\s·]+)/) || [])[1];
  if (bgFiles.length > 1 && prevBg === pick) pick = bgFiles[(PH + 1) % bgFiles.length];
  return pick;
}
const BG = pickBackground();

// ---------- channel badge (fixed, whole video) from general/brand/brand.json ----------
const BRAND_FILE = join(HERE, "general", "brand", "brand.json");
const BRAND = existsSync(BRAND_FILE) ? JSON.parse(readFileSync(BRAND_FILE, "utf8")) : null;

const W = 1080, H = 1920;
const r3 = (n) => Math.round(n * 1000) / 1000;
const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- layout ----------
const L = {
  captionTop: 908,        // caption in the middle: between the cards and the avatar — eyes stay in one band
  chipTop: 900,            // mini Follow / Like CTA chip: same band as the caption (≈900–1050), above the sticker
  cardTop: 200,            // wrapper top (label 112px + card 560px) — titles stay below the top 200px app UI (tabs)
  cardW: 460, cardH: 560, labelH: 112,   // label row 96px + 16px gap so y/g/p tails never touch the card
  slots: { left: 60, right: 560 },
  charTop: 1080, charW: 620, charH: 470,   // sticker ≈1080–1550 (same size as before)
  badgeTop: 1635, badgeH: 84,             // channel handle ≈1635–1719: as low as possible while staying above Reels/Shorts caption UI
  charShift: 130,          // how far the sticker slides toward the side it points from
};
const cardBottom = L.cardTop + L.labelH + L.cardH;               // 1020
const cardTarget = (side) => ({ x: L.slots[side] + L.cardW / 2, y: cardBottom + 14 });

// ---------- timing ----------
const tokens = fullText.split(/\s+/).filter(Boolean);
const voiceAudio = join(HERE, "assets/voice/script.mp3");
const voiceWords = join(HERE, "assets/voice/script.words.json");
let words, hasVoice = false;
if (existsSync(voiceWords) && existsSync(voiceAudio)) {
  const vw = JSON.parse(readFileSync(voiceWords, "utf8")).words;
  if (vw.length === tokens.length) { words = vw; hasVoice = true; }
  else console.warn(`⚠ voice has ${vw.length} words but script has ${tokens.length} — run ./make.sh --revoice. Using estimates.`);
}
if (!words) {
  let t = 0.3;
  words = tokens.map((w) => {
    const d = 0.16 + 0.045 * w.length;
    const out = { word: w, start: r3(t), end: r3(t + d) };
    t += d + 0.04 + (/[,;]$/.test(w) ? 0.22 : /[.?!]$/.test(w) ? 0.5 : 0);
    return out;
  });
}
let wi = 0;
const lines = S.lines.map((l) => {
  const n = l.text.split(/\s+/).filter(Boolean).length;
  const ws = words.slice(wi, wi + n); wi += n;
  return { ...l, words: ws, start: Math.max(0, r3(ws[0].start - 0.08)) };
});
// With a real voice: re-time the silences of the single take (never the words).
// - after a line with "pause": silence = exactly that many seconds (important beats)
// - other line ends: natural gap capped at maxLineGap (ElevenLabs often leaves 0.6–0.8s of dead air)
// - inside a line: natural gap capped at maxWordGap
// Every cut sits inside the silence between two words (never in a word, nothing replayed), with tiny fades.
const voiceClips = [];
if (hasVoice) {
  const MAX_LINE = S.maxLineGap ?? 0.38, MAX_WORD = S.maxWordGap ?? 0.28;
  const flat = []; lines.forEach((l, li) => l.words.forEach((w, wi) => flat.push({ ...w, li, last: wi === l.words.length - 1 })));
  const shift = new Array(flat.length).fill(0);
  let off = 0, clipSrc = Math.max(0, flat[0].start - 0.06), clipAt = clipSrc;
  for (let k = 0; k < flat.length - 1; k++) {
    const cur = flat[k], nxt = flat[k + 1], natural = nxt.start - cur.end;
    const l = lines[cur.li];
    // punctuation mid-line is a written beat — "…" , ; : ? ! — keep up to 0.5s and the word's trailing-off sound: the
    // voice pauses there on purpose (the free voice pads them, scripts/free-voice.py PAUSES), a 0.28s cap chopped it
    const beat = !cur.last && /(…|\.\.\.|[,;:?!])["')”’]?$/.test(cur.word);
    const target = cur.last ? (l.pause != null ? l.pause : Math.min(natural, MAX_LINE)) : Math.min(natural, beat ? (S.maxBeatGap ?? 0.5) : MAX_WORD);
    if (Math.abs(target - natural) > 0.02) {
      const tail = Math.max(0, Math.min(beat ? 0.3 : 0.08, natural / 2)), head = Math.max(0, Math.min(0.06, natural / 2));
      const aSrc = cur.end + tail, bSrc = nxt.start - head;
      voiceClips.push({ at: r3(clipAt), media: r3(clipSrc), dur: r3(aSrc - clipSrc) });
      off += target - natural;
      clipSrc = bSrc; clipAt = bSrc + off;
    }
    shift[k + 1] = off;
  }
  const lastW = flat[flat.length - 1];
  voiceClips.push({ at: r3(clipAt), media: r3(clipSrc), dur: r3(lastW.end + 0.35 - clipSrc) });
  let k = 0;
  lines.forEach((l) => {
    l.words = l.words.map((w) => { const o = shift[k++]; return { ...w, start: r3(w.start + o), end: r3(w.end + o) }; });
    l.start = Math.max(0, r3(l.words[0].start - 0.08));
  });
}
const lastLine = lines[lines.length - 1];
const total = r3(lastLine.words[lastLine.words.length - 1].end + (S.outro ?? 1));
lines.forEach((l, i) => { l.end = i < lines.length - 1 ? lines[i + 1].start : total; });

// anything that starts before this is on the first frame (the hook + the cover): it must already be visible there
const HOOK_AT = 0.05;
const norm = (x) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// ---------- cards: from script.json "cards" ----------
// Two-comparison format (BRAND.md §2): every card is data, no hand-written HTML needed:
//   "cards": { "celsius": { "label": "Celsius", "big": "°C", "sub": "most of the world", "color": "blue",
//                           "facts": [["Water freezes", "0°C"], ["Water boils", "100°C"]] }, … }
// big = the symbol/value in the card's colour, sub = one short line under it, facts = 1–3 [label, value] rows.
// Fact rows have ids #<key>-f1, #<key>-f2… — a {type:"pop", el:"#celsius-f1", word:"freezing"} action reveals one on a
// spoken word; facts no action reveals pop in one by one on the card's first "focus" line.
// A card can still be a hand-made mock UI: { "label": "…", "html": "<div class=\"doc\">…" } (Joe's name in it, §7).
const COLORS = { blue: "#2f6bff", orange: "#ff4d2e", green: "#16a34a", red: "#c62828", ink: "#161616" };
const popped = new Set(S.lines.flatMap((l) => (l.actions || []).filter((a) => a.type === "pop").map((a) => a.el)));
const bigSize = (t) => { const n = [...t].length; return n <= 3 ? 150 : n <= 5 ? 120 : n <= 7 ? 96 : 76; };
const CARDS = {};
for (const [key, c] of Object.entries(S.cards || {})) {
  if (c.html) { CARDS[key] = c; continue; }
  const color = COLORS[c.color] || c.color || COLORS.blue;
  // 3 facts use the compact rows (.f3) so the last one keeps its bottom margin; a long value shrinks to the 386px row
  const f3 = (c.facts || []).length > 2, base = f3 ? 42 : 54;
  const facts = (c.facts || []).map(([k, v], i) => {
    const id = `${key}-f${i + 1}`, px = Math.min(base, Math.floor(386 / ([...String(v)].length * 0.6)));
    const fact = `<div id="${id}" class="g-fact${popped.has(`#${id}`) ? " later" : ""}"><span>${esc(k)}</span><b${px < base ? ` style="font-size:${px}px"` : ""}>${esc(v)}</b></div>`;
    // a fact that pops in later leaves no blank white: its label already shows with a "?" (a teaser for the answer),
    // and the answer pops over it on the spoken word
    const ph = popped.has(`#${id}`) ? `<div id="${id}-ph" class="g-fact g-ph"><span>${esc(k)}</span><b>?</b></div>` : "";
    return `<div class="g-slot">${ph}${fact}</div>`;
  });
  // "art": an inline SVG scene (420×260) instead of the big symbol; its .draw paths (pathLength="1") sketch in and
  // "motion": [{el, x, y, rot, dur, yoyo, origin, delay}] loops parts for as long as the card is on screen
  const top = c.art ? `<div class="g-art">${c.art}</div>` : `<div class="g-big" style="font-size:${bigSize(c.big || "")}px">${esc(c.big || "")}</div>`;
  CARDS[key] = { label: c.label, facts: facts.length, art: !!c.art, motion: c.motion || [], html: `
    <div class="gcard${f3 ? " f3" : ""}" style="--c:${color}">
      <div class="g-top${c.art ? " art" : ""}">${top}${c.sub ? `<div class="g-sub">${esc(c.sub)}</div>` : ""}</div>
      <div class="g-facts">${facts.join("")}</div>
    </div>` };
}
for (const p of Object.values(S.pairs || {})) for (const k of [p.left, p.right]) if (!CARDS[k]) throw new Error(`card "${k}" is used in "pairs" but missing from "cards" in script.json`);

// ---------- build ----------
const els = [], fx = [], audio = [], tl = [];
const sfxCues = [];
const cue = (key, at) => sfxCues.push({ key, at: r3(at) });
// finite yoyo repeat (not -1) so the timeline keeps a real length and stays seekable
const loopMotion = (m, start, end) => `tl.fromTo("${m.el}", {x:0, y:0, rotation:0${m.origin ? `, transformOrigin:"${m.origin}"` : ""}}, {x:${m.x || 0}, y:${m.y || 0}, rotation:${m.rot || 0}, duration:${m.dur}, ease:"${m.yoyo ? "sine.inOut" : "none"}", yoyo:${!!m.yoyo}, repeat:${Math.ceil((end - start) / m.dur)}}, ${r3(start + (m.delay || 0))});`;

// full-frame paper background (2% overscale hides edge artifacts) with a slow drift
if (BG) {
  els.push(`<img id="bg-paper" class="clip bg" src="general/background/${BG.replace(/ /g, "%20")}" alt="" data-start="0" data-duration="${total}" data-track-index="0" />`);
  tl.push(`tl.fromTo("#bg-paper", {scale:1.02}, {scale:1.07, duration:${total}, ease:"none"}, 0);`);
}

// cards (+ focus ring) per pair
const pairIds = [...new Set(lines.map((l) => l.pair))].filter((p) => S.pairs[p]);
pairIds.forEach((pid, pi) => {
  const pl = lines.filter((l) => l.pair === pid);
  const pairEnd = pl[pl.length - 1].end;
  const isLast = pairEnd >= total - 0.01;
  if (!isLast) cue("whoosh", pairEnd - 0.34);
  for (const side of ["left", "right"]) {
    const key = S.pairs[pid][side];
    const showLine = pl.find((l) => l.show === side) || pl[0];
    const start = showLine.start, id = `card-${key}`;
    els.push(`<div id="${id}" class="clip card-wrap" style="left:${L.slots[side]}px" data-start="${start}" data-duration="${r3(pairEnd - start)}" data-track-index="${1 + (side === "right")}">
        <div class="card-label"${[...CARDS[key].label].length > 15 ? ' style="font-size:54px"' : [...CARDS[key].label].length > 11 ? ' style="font-size:60px"' : ""}>${esc(CARDS[key].label)}</div><div class="card">${CARDS[key].html}</div></div>`);
    tl.push(`tl.fromTo("#${id}", {scale:0.4, opacity:0, y:60, rotation:${side === "left" ? -8 : 8}}, {scale:1, opacity:1, y:0, rotation:0, duration:0.5, ease:"back.out(1.9)"}, ${start});`);
    if (!isLast) tl.push(`tl.to("#${id}", {scale:0.7, opacity:0, x:${side === "left" ? -120 : 120}, duration:0.32, ease:"power2.in"}, ${r3(pairEnd - 0.32)});`);
    if (CARDS[key].art) tl.push(`tl.fromTo("#${id} .draw", {strokeDasharray:1, strokeDashoffset:1}, {strokeDashoffset:0, duration:0.6, stagger:0.1, ease:"power2.out"}, ${r3(start + 0.2)});`);
    for (const m of CARDS[key].motion || []) tl.push(loopMotion(m, start, pairEnd));
    // generic cards: facts no action reveals pop in one by one on the card's first "focus" line
    const focusLine = pl.find((l) => l.focus === side);
    for (let i = 1; focusLine && i <= (CARDS[key].facts || 0); i++) {
      const fid = `#${key}-f${i}`;
      if (popped.has(fid)) continue;
      const t = r3(focusLine.start + 0.45 + (i - 1) * 0.4);
      tl.push(`tl.fromTo("${fid}", {opacity:0, scale:0.6, y:16}, {opacity:1, scale:1, y:0, duration:0.35, ease:"back.out(2.4)"}, ${t});`);
      cue("tap", t);
    }
  }
});

// hook scene: script.json "intro": {art: "<svg viewBox='0 0 950 630'>…", motion: [...]} shows a big animated panel
// during the "intro" lines, so the first second is motion, not text only (viewers swipe away from a bare caption)
// "scenes": {"<pair>": {art, motion}} = the same big panel behind lines with that pair (e.g. a mid-reel follow ask)
const SCENES = { ...(S.intro ? { intro: S.intro } : {}), ...(S.scenes || {}) };
for (const [name, sc] of Object.entries(SCENES)) {
  const sl = lines.filter((l) => l.pair === name);
  if (!sc?.art || !sl.length) continue;
  const start = sl[0].start, end = sl[sl.length - 1].end, id = name === "intro" ? "intro-scene" : `scene-${name}`;
  els.push(`<div id="${id}" class="clip intro-scene" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="1">${sc.art}</div>`);
  if (start < HOOK_AT) {
    // the reel's first frame is the hook AND the cover the feeds show: the scene is already there, fully drawn, and
    // only settles (it used to pop in from nothing, so frame 0 was empty paper with a small sticker)
    tl.push(`tl.fromTo("#${id}", {scale:1.05}, {scale:1, duration:0.6, ease:"power2.out"}, ${start});`);
  } else {
    tl.push(`tl.fromTo("#${id}", {scale:0.7, opacity:0, rotation:-3}, {scale:1, opacity:1, rotation:0, duration:0.4, ease:"back.out(1.8)"}, ${start});`);
    tl.push(`tl.fromTo("#${id} .draw", {strokeDasharray:1, strokeDashoffset:1}, {strokeDashoffset:0, duration:0.7, stagger:0.15, ease:"power2.out"}, ${r3(start + 0.15)});`);
  }
  for (const m of sc.motion || []) tl.push(loopMotion(m, start, end));
  tl.push(`tl.to("#${id}", {scale:0.75, opacity:0, y:-40, duration:0.3, ease:"power2.in"}, ${r3(end - 0.3)});`);
  cue("whoosh", end - 0.34);
}

// ---------- hook headline: big words on top from frame 0 (the swipe is decided in the first second) ----------
// script.json "hook": "A *hurricane* and a *typhoon* are the same storm!" (≤ ~45 characters reads best; *word* = orange);
// left out, it is the hook line itself, with the card names in orange. "hook": false = no headline.
// It shows from frame 0 to the end of the hook ("intro") lines — also the cover YouTube and TikTok pick — and the hook
// words it already shows are not repeated as captions. Each orange word bumps when the voice says it.
const hookLines = lines.filter((l) => l.pair === "intro");
const hookSpan = hookLines.length ? hookLines : [lines[0]];
const hookAuto = S.hook === undefined || S.hook === true;
const hookSrc = S.hook === false ? null : hookAuto ? hookSpan.map((l) => l.text).join(" ") : String(S.hook);
const HOOK = hookSrc ? { end: hookSpan[hookSpan.length - 1].end, auto: hookAuto } : null;
if (HOOK) {
  const names = new Set(Object.values(S.cards || {}).map((c) => norm(c.label)).filter(Boolean));
  const ems = [];
  const html = hookSrc.split(/\s+/).filter(Boolean).map((w) => {
    const star = /^\*.*\*[^\w]*$/.test(w), bare = w.replace(/\*/g, "");
    const hot = star || (hookAuto && names.has(norm(bare)));
    if (!hot) return esc(bare);
    const m = bare.match(/^(.*?)([^\w]*)$/), id = `hook-em-${ems.length}`;
    ems.push({ id, word: m[1] });
    return `<em id="${id}">${esc(m[1])}</em>${esc(m[2])}`;
  }).join(" ");
  const n = [...hookSrc.replace(/\*/g, "")].length;
  // two lines across 940px: Fredoka Bold averages ≈ 0.6em a character (0.52 gave 3 lines that ran into the scene)
  const px = Math.max(50, Math.min(96, Math.floor((940 * 2) / (n * 0.6))));
  els.push(`<div id="hook-title" class="clip hook-title" style="font-size:${px}px" data-start="0" data-duration="${r3(HOOK.end)}" data-track-index="2"><span class="hook-txt">${html}</span></div>`);
  tl.push(`tl.fromTo("#hook-title", {scale:1.04}, {scale:1, duration:0.5, ease:"power2.out"}, 0);`);
  tl.push(`tl.to("#hook-title", {opacity:0, y:-30, duration:0.3, ease:"power2.in"}, ${r3(Math.max(0.4, HOOK.end - 0.3))});`);
  const spoken = hookSpan.flatMap((l) => l.words);
  ems.forEach((e) => {
    const w = spoken.find((x) => norm(x.word) === norm(e.word));
    if (w && w.start > 0.05) tl.push(`tl.fromTo("#${e.id}", {scale:1}, {scale:1.16, duration:0.14, yoyo:true, repeat:1, ease:"power2.out"}, ${r3(w.start)});`);
  });
}

// focus / dim / ring per line
lines.forEach((l) => {
  const P = S.pairs[l.pair];
  if (!P) return;   // intro / recap / CTA lines have no cards
  const C = (s) => `#card-${P[s]}`;
  const target = l.focus || l.show;
  if (l.show) {
    // newly shown card is the target; the other (if visible) dims a bit
    const other = l.show === "left" ? "right" : "left";
    if (l.show === "right") tl.push(`tl.to("${C(other)}", {scale:0.95, opacity:0.55, duration:0.3}, ${l.start});`);
  } else if (l.focus) {
    const other = l.focus === "left" ? "right" : "left";
    tl.push(`tl.to("${C(l.focus)}", {scale:1.06, opacity:1, duration:0.35, ease:"power3.out"}, ${l.start});`);
    tl.push(`tl.to("${C(other)}", {scale:0.92, opacity:0.3, duration:0.35, ease:"power3.out"}, ${l.start});`);
  } else {
    tl.push(`tl.to(["${C("left")}","${C("right")}"], {scale:1, opacity:1, duration:0.3, ease:"power3.out"}, ${l.start});`);
  }
  // no border/ring on the target card: the arrow alone points at it (a ring covers the card label)
  // the question ("How are they different?" / "What's the difference?") → both cards wiggle + floating "?" marks
  if (l.question || /difference\?|are they different\?/i.test(l.text)) {
    tl.push(`tl.to(["${C("left")}","${C("right")}"], {rotation:3, duration:0.09, yoyo:true, repeat:5, ease:"sine.inOut"}, ${r3(l.start + 0.1)});`);
    tl.push(`tl.set(["${C("left")}","${C("right")}"], {rotation:0}, ${r3(l.start + 0.7)});`);
    const qs = [[250, 1120, -14], [800, 1090, 12], [880, 1300, 18]];
    qs.forEach(([x, y, rot], k) => {
      const id = `q-${l.start.toString().replace(".", "_")}-${k}`;
      fx.push(`<div id="${id}" class="clip qmark" style="left:${x}px;top:${y}px" data-start="${r3(l.start + k * 0.12)}" data-duration="${r3(l.end - l.start - k * 0.12)}" data-track-index="7">?</div>`);
      tl.push(`tl.fromTo("#${id}", {scale:0, rotation:${rot * 2}, y:30, opacity:0}, {scale:1, rotation:${rot}, y:0, opacity:1, duration:0.35, ease:"back.out(3)"}, ${r3(l.start + k * 0.12)});`);
      tl.push(`tl.to("#${id}", {y:-26, duration:0.6, yoyo:true, repeat:1, ease:"sine.inOut"}, ${r3(l.start + 0.45 + k * 0.12)});`);
    });
  }
});

// recap: 2x2 tiles that tick in one per line and stay until the end
const recapLines = lines.filter((l) => l.recap);
// the solo tile's "means" is one nowrap line in a 694px box: shrink a long one (Fredoka ≈ 0.5em/char) so it never runs off the tile
const eqFit = (t, base) => { const px = Math.min(base, Math.floor(694 / ([...t].length * 0.5))); return px < base ? ` style="font-size:${px}px"` : ""; };
recapLines.forEach((l, k) => {
  const col = k % 2, row = Math.floor(k / 2);
  // a single tile ("Joe's tip") is one big centered tile; ≤ 2 tiles sit mid-way so the card area isn't half empty
  const solo = recapLines.length === 1;
  // solo tile with "recap": {art: "<svg viewBox='0 0 700 300'>…", motion: [...]} = a tall tile with an animated scene on top
  const art = solo && l.recap.art;
  const x = solo ? (W - 800) / 2 : L.slots[col ? "right" : "left"];
  const y = art ? L.cardTop + 40 : L.cardTop + 40 + row * 300 + (recapLines.length <= 2 ? 150 : 0);
  const id = `recap-${k + 1}`;
  els.push(`<div id="${id}" class="clip recap-tile${solo ? " solo" : ""}${art ? " has-art" : ""}" style="left:${x}px;top:${y}px" data-start="${l.start}" data-duration="${r3(total - l.start)}" data-track-index="3">
      ${art ? `<div class="rt-art">${l.recap.art}</div>` : ""}<div class="rt-term"${!solo && l.recap.term.length > 8 ? ' style="font-size:72px"' : ""}>${esc(l.recap.term)}</div><div class="rt-eq"${solo ? eqFit(l.recap.means, art ? 56 : 64) : ""}>${solo ? "" : "= "}${esc(l.recap.means)}</div><div class="rt-check">✓</div></div>`);
  tl.push(`tl.fromTo("#${id}", {scale:0.5, opacity:0, rotation:${col ? 6 : -6}}, {scale:1, opacity:1, rotation:0, duration:0.45, ease:"back.out(2)"}, ${l.start});`);
  if (art) {
    tl.push(`tl.fromTo("#${id} .draw", {strokeDasharray:1, strokeDashoffset:1}, {strokeDashoffset:0, duration:0.6, stagger:0.12, ease:"power2.out"}, ${r3(l.start + 0.25)});`);
    for (const m of l.recap.motion || []) tl.push(loopMotion(m, l.start, total));
  }
  tl.push(`tl.fromTo("#${id} .rt-check", {scale:0}, {scale:1, duration:0.3, ease:"back.out(3)"}, ${r3(l.start + 0.35)});`);
  // the newest tile is the one being said; earlier ones dim slightly
  recapLines.slice(0, k).forEach((_, m) => tl.push(`tl.to("#recap-${m + 1}", {opacity:0.55, scale:0.96, duration:0.3}, ${l.start});`));
});
if (recapLines.length) cue("whoosh-big", recapLines[0].start - 0.12);
const ctaLine = lines.find((l) => l.cta);
if (ctaLine && recapLines.length) tl.push(`tl.to(${JSON.stringify(recapLines.map((_, m) => `#recap-${m + 1}`))}, {opacity:1, scale:1, duration:0.3}, ${ctaLine.start});`);

// ---------- mini CTA chips: a fast Follow (Joe's avatar + handle, the + turns into a check) or Like (orange button) ----------
// Both rise: up from below the caption band with a small overshoot, then float up and away (the +1 rises too).
// script.json: any line can carry "ctaChip": "follow" | "like" (a CTA in the middle); the closing CTA line ("cta": true)
// gets the chip of its CTA type unless it says "ctaChip": false. They pop in the caption band between the cards and the
// sticker for ~1.5 s, and the captions skip that moment.
const CHIP_DUR = { follow: 1.5, like: 1.3 };
const chips = lines.map((l) => {
  const kind = l.ctaChip === false ? null : l.ctaChip || (l.cta ? CTA_TYPE : null);
  if (!CHIP_DUR[kind]) { if (l.ctaChip) console.warn(`⚠ ctaChip "${l.ctaChip}" — use "follow" or "like"`); return null; }
  const at = r3(l.start + 0.05);
  return { kind, at, end: r3(at + CHIP_DUR[kind]) };
}).filter(Boolean);
const underChip = (a, b) => chips.some((c) => a < c.end && b > c.at);

// captions in the middle (between cards and avatar): 1–3 word chunks, break on punctuation
let ci = 0;
lines.forEach((l) => {
  const chunks = []; let cur = [];
  // ≤ 16 chars per chunk: a longer one wraps to a 2nd line at 100px and covers the card labels
  const fits = (ws, w) => [...ws, w].map((x) => x.word).join(" ").length <= 16;
  l.words.forEach((w, i) => {
    if (cur.length && !fits(cur, w)) { chunks.push(cur); cur = []; }
    cur.push(w);
    if (cur.length === 3 || /[,.?!;]$/.test(w.word) || i === l.words.length - 1) { chunks.push(cur); cur = []; }
  });
  if (HOOK?.auto && hookSpan.includes(l)) return;   // the hook headline already shows these words, big
  chunks.forEach((c, k) => {
    const start = k === 0 ? l.start : r3(c[0].start - 0.04);
    const end = k < chunks.length - 1 ? r3(chunks[k + 1][0].start - 0.04) : l.end;
    if (underChip(start, end)) return; // a mini CTA chip owns the caption band right now
    const id = `cap-${++ci}`;
    els.push(`<div id="${id}" class="clip caption" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="4">${esc(c.map((w) => w.word).join(" "))}</div>`);
    tl.push(`tl.fromTo("#${id}", {scale:0.75, opacity:0, y:10}, {scale:1, opacity:1, y:0, duration:0.18, ease:"back.out(2.5)"}, ${start});`);
  });
});

// reactions: one sticker per line (merged when repeated), slides toward the side it points from,
// with a hand-drawn arrow from the fingertip straight to the card being talked about.
const charPlace = (name, cx) => {
  const st = STICKERS[name]; if (!st) throw new Error(`Unknown sticker "${name}" — see ${STICKER_DIR}/stickers.json`);
  const s = Math.min(L.charW / st.w, L.charH / st.h);
  const w = st.w * s, h = st.h * s;
  const left = cx - w / 2, top = L.charTop + L.charH - h;
  return { st, w, h, left, top, tip: st.tip ? { x: left + st.tip[0] * w, y: top + st.tip[1] * h } : null };
};
lines.forEach((l, i) => {
  const same = i > 0 && lines[i - 1].react === l.react && lines[i - 1].focus === l.focus && lines[i - 1].show === l.show;
  const st = STICKERS[l.react];
  const target = l.focus || l.show;
  // slide away from the target so the finger aims across at it
  let shift = 0;
  if (st?.dir && target) shift = (target === "left" ? 1 : -1) * L.charShift;
  if (st?.dir === "left" || st?.dir === "up-left") shift = Math.abs(shift) || L.charShift;
  if (st?.dir === "right" || st?.dir === "up-right") shift = -(Math.abs(shift) || L.charShift);
  const cx = W / 2 + shift;
  if (!same) {
    let j = i; while (j + 1 < lines.length && lines[j + 1].react === l.react && lines[j + 1].focus === l.focus && lines[j + 1].show === l.show) j++;
    const id = `react-${i + 1}`;
    const p = charPlace(l.react, cx);
    els.push(`<img id="${id}" class="clip reaction" src="${STICKER_URL}/${l.react}.png" alt="" style="left:${r1(p.left)}px;top:${r1(p.top)}px;width:${r1(p.w)}px;height:${r1(p.h)}px" data-start="${l.start}" data-duration="${r3(lines[j].end - l.start)}" data-track-index="5" />`);
    // starts visible (squashed, a little low) and springs up: fading in from 0 left one frame with no avatar at every
    // sticker change — at a topic switch, with the cards and caption also swapping, the whole frame went blank
    tl.push(`tl.fromTo("#${id}", {scaleX:1.14, scaleY:0.86, y:40}, {scaleX:1, scaleY:1, y:0, duration:0.42, ease:"elastic.out(1, 0.55)"}, ${l.start});`);
    // (no ink "impact burst" lines: they read as stray doodles once the sticker slides — removed after review)

    // arrow from fingertip → target card
    if (p.tip && target && S.pairs[l.pair]) {
      const to = cardTarget(target);
      const from = { x: p.tip.x + (to.x < p.tip.x ? -18 : 18), y: p.tip.y - 22 };
      const mid = { x: (from.x + to.x) / 2 + (to.x < from.x ? 60 : -60), y: (from.y + to.y) / 2 + 20 };
      // approx length of the quadratic curve
      let len = 0, prev = from;
      for (let k = 1; k <= 30; k++) { const t = k / 30; const x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * mid.x + t * t * to.x; const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * mid.y + t * t * to.y; len += Math.hypot(x - prev.x, y - prev.y); prev = { x, y }; }
      const ang = Math.atan2(to.y - mid.y, to.x - mid.x) * 180 / Math.PI;
      const aid = `arrow-${i + 1}`;
      const t0 = r3(l.start + 0.18);
      fx.push(`<svg id="${aid}" class="clip arrow" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-start="${t0}" data-duration="${r3(lines[j].end - t0 - 0.05)}" data-track-index="8">
        <path id="${aid}-p" d="M${r1(from.x)},${r1(from.y)} Q${r1(mid.x)},${r1(mid.y)} ${r1(to.x)},${r1(to.y)}" stroke-dasharray="${r1(len)}" stroke-dashoffset="${r1(len)}" />
        <g transform="translate(${r1(to.x)},${r1(to.y)}) rotate(${r1(ang)})"><path id="${aid}-h" d="M-34,-22 L4,0 L-34,22" /></g></svg>`);
      tl.push(`tl.to("#${aid}-p", {strokeDashoffset:0, duration:0.32, ease:"power2.out"}, ${t0});`);
      tl.push(`tl.fromTo("#${aid}-h", {opacity:0, scale:0.2, transformOrigin:"0px 0px"}, {opacity:1, scale:1, duration:0.18, ease:"back.out(3)"}, ${r3(t0 + 0.28)});`);
      tl.push(`tl.to("#${aid}", {opacity:0, duration:0.2}, ${r3(lines[j].end - 0.25)});`);
      // card gets a little bump when the arrow lands
      if (S.pairs[l.pair]) tl.push(`tl.fromTo("#card-${S.pairs[l.pair][target]} .card", {y:0}, {y:-14, duration:0.12, yoyo:true, repeat:1, ease:"power2.out"}, ${r3(t0 + 0.3)});`);
      cue(target === "left" ? "swoosh-left" : "swoosh-right", t0 - 0.02);
      cue("tap", t0 + 0.3);
    }
  }
});

// mini CTA chips (see above): elements + motion. Deterministic GSAP only, so every frame seeks exactly.
const PLUS = `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 4v16M4 12h16" /></svg>`;
const CHECK = `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4.5 12.5l5 5 10-11" /></svg>`;
const HEART = `M12 20.5s-7.6-4.6-9.5-9.2C1.1 7.9 3.2 4.5 6.7 4.5c2 0 3.6 1.1 4.3 2.6.7-1.5 2.4-2.6 4.3-2.6 3.5 0 5.6 3.4 4.2 6.8-1.9 4.6-7.5 9.2-7.5 9.2z`;
const CHIP_AVATAR = BRAND?.ctaAvatar || BRAND?.avatar;
const handleHtml = (BRAND?.parts || [[BRAND?.handle || "", "hot"]]).map(([t, c]) => `<span class="mc-${c === "ink" ? "ink" : "hot"}">${esc(t)}</span>`).join("");
chips.forEach((c, k) => {
  const id = `mc-${k + 1}`, t = c.at, d = r3(c.end - c.at);
  if (c.kind === "follow") {
    const SP = [[-70, -60], [0, -86], [70, -60], [-84, 10], [84, 10]];
    fx.push(`<div id="${id}" class="clip mini-cta" style="top:${L.chipTop}px" data-start="${t}" data-duration="${d}" data-track-index="7"><div id="${id}-in" class="mc-pill">
      <div id="${id}-av" class="mc-av">${CHIP_AVATAR ? `<img id="${id}-img" src="general/brand/${CHIP_AVATAR}" alt="" />` : ""}<span id="${id}-rip" class="mc-rip"></span>${
        SP.map((_, n) => `<span id="${id}-s${n}" class="mc-spark"></span>`).join("")}<span id="${id}-plus" class="mc-badge mc-plus">${PLUS}</span><span id="${id}-check" class="mc-badge mc-check">${CHECK}</span></div>
      <div class="mc-name">${handleHtml}</div></div></div>`);
    tl.push(`tl.fromTo("#${id}-in", {y:110, scale:0.8, opacity:0}, {y:0, scale:1, opacity:1, duration:0.34, ease:"back.out(1.7)"}, ${t});`);
    tl.push(`tl.to("#${id}-av", {scale:0.88, duration:0.06, yoyo:true, repeat:1, ease:"power2.out"}, ${r3(t + 0.45)});`);
    tl.push(`tl.fromTo("#${id}-rip", {scale:0.2, opacity:0.45}, {scale:2.6, opacity:0, duration:0.3, ease:"power2.out", immediateRender:false}, ${r3(t + 0.47)});`);
    tl.push(`tl.to("#${id}-plus", {opacity:0, duration:0.04}, ${r3(t + 0.5)});`);
    tl.push(`tl.fromTo("#${id}-check", {scale:0.3, opacity:0}, {scale:1, opacity:1, duration:0.3, ease:"back.out(3)"}, ${r3(t + 0.5)});`);
    SP.forEach(([dx, dy], n) => tl.push(`tl.fromTo("#${id}-s${n}", {x:0, y:0, scale:0.4, opacity:1}, {x:${dx}, y:${dy}, scale:1, opacity:0, duration:0.35, ease:"power2.out", immediateRender:false}, ${r3(t + 0.52)});`));
    tl.push(`tl.to("#${id}-in", {y:-80, scale:0.92, opacity:0, duration:0.24, ease:"power2.in"}, ${r3(c.end - 0.26)});`);
    cue("pop", t); cue("tap", t + 0.45); cue("check", t + 0.5);
  } else {
    const DOTS = [[0, -64], [46, -46], [64, 0], [46, 46], [0, 64], [-46, 46], [-64, 0], [-46, -46]];
    fx.push(`<div id="${id}" class="clip mini-cta" style="top:${L.chipTop + 10}px" data-start="${t}" data-duration="${d}" data-track-index="7"><div id="${id}-in" class="mc-likewrap">
      <div id="${id}-btn" class="mc-like"><div class="mc-hic"><span id="${id}-rip" class="mc-lrip"></span>${
        DOTS.map((_, n) => `<span id="${id}-d${n}" class="mc-dot"></span>`).join("")}<svg class="mc-heart" viewBox="0 0 24 24"><path d="${HEART}" fill="none" /></svg><svg id="${id}-fill" class="mc-heart mc-fill" viewBox="0 0 24 24"><path d="${HEART}" /></svg></div>
        <div class="mc-ltxt"><span id="${id}-a">Like</span><span id="${id}-b" class="mc-liked">Liked</span></div></div>
      <span id="${id}-p1" class="mc-plus1">+1</span></div></div>`);
    tl.push(`tl.fromTo("#${id}-in", {y:110, scale:0.8, opacity:0}, {y:0, scale:1, opacity:1, duration:0.34, ease:"back.out(1.7)"}, ${t});`);
    tl.push(`tl.to("#${id}-btn", {scale:0.86, duration:0.06, yoyo:true, repeat:1, ease:"power2.out"}, ${r3(t + 0.35)});`);
    tl.push(`tl.fromTo("#${id}-rip", {scale:0.4, opacity:0.5}, {scale:2.2, opacity:0, duration:0.33, ease:"power2.out", immediateRender:false}, ${r3(t + 0.38)});`);
    tl.push(`tl.fromTo("#${id}-fill", {scale:0}, {scale:1, duration:0.3, ease:"back.out(3)"}, ${r3(t + 0.4)});`);
    tl.push(`tl.to("#${id}-a", {opacity:0, duration:0.04}, ${r3(t + 0.4)});`);
    tl.push(`tl.fromTo("#${id}-b", {opacity:0}, {opacity:1, duration:0.04}, ${r3(t + 0.4)});`);
    DOTS.forEach(([dx, dy], n) => tl.push(`tl.fromTo("#${id}-d${n}", {x:0, y:0, scale:0.3, opacity:1}, {x:${dx}, y:${dy}, scale:1, opacity:0, duration:0.33, ease:"power2.out", immediateRender:false}, ${r3(t + 0.42)});`));
    tl.push(`tl.fromTo("#${id}-p1", {y:14, scale:0.6, opacity:0}, {y:0, scale:1.1, opacity:1, duration:0.15, ease:"back.out(2)"}, ${r3(t + 0.45)});`);
    tl.push(`tl.to("#${id}-p1", {y:-70, opacity:0, duration:0.45, ease:"power1.out"}, ${r3(t + 0.8)});`);
    tl.push(`tl.to("#${id}-in", {y:-80, scale:0.92, opacity:0, duration:0.24, ease:"power2.in"}, ${r3(c.end - 0.26)});`);
    cue("pop", t); cue("tap", t + 0.35); cue("check", t + 0.4);
  }
});

// actions
const wordTime = (l) => { const w = l.words.find((x) => x.word.toLowerCase().replace(/[^a-z]/g, "") === (l.actionWord || "").toLowerCase().replace(/[^a-z]/g, "")); return w ? w.start : l.start + 0.4; };
const timeOf = (l, word) => { const w = l.words.find((x) => norm(x.word) === norm(word)); if (!w) console.warn(`⚠ action word "${word}" not found in "${l.text}"`); return w ? w.start : l.start + 0.4; };
lines.forEach((l) => {
  // generic, reusable actions: {type:"pop", el, word, sfx} shows a hidden (.later) element on a word;
  // {type:"swap", from, to, word, sfx} replaces one value with another (e.g. a balance changing)
  (l.actions || []).forEach((a) => {
    const t = r3(timeOf(l, a.word) + (a.delay || 0));
    if (a.sfx) cue(a.sfx, t);
    // {type:"pulse", el, word}: a quick scale bump + highlight on something already visible (e.g. a number the voice says)
    if (a.type === "pulse") {
      tl.push(`tl.fromTo("${a.el}", {scale:1}, {scale:1.12, duration:0.16, yoyo:true, repeat:1, ease:"power2.out"}, ${t});`);
      tl.push(`tl.fromTo("${a.el}", {backgroundColor:"rgba(255,216,77,0)"}, {backgroundColor:"rgba(255,216,77,0.85)", duration:0.16, yoyo:true, repeat:3, ease:"sine.inOut", immediateRender:false}, ${t});`);
    }
    if (a.type === "pop" && /^#[\w-]+-f\d+$/.test(a.el) && popped.has(a.el)) {
      // a card fact with its "?" teaser: the label stays exactly where it is and only the "?" turns into the answer
      // (popping the whole row over the teaser showed the label twice and a "?" behind the answer for a few frames)
      tl.push(`tl.set("${a.el}-ph", {opacity:0}, ${t});`);
      tl.push(`tl.set("${a.el}", {opacity:1}, ${t});`);
      tl.push(`tl.fromTo("${a.el} b", {opacity:0, scale:0.6, y:12, transformOrigin:"0% 60%"}, {opacity:1, scale:1, y:0, duration:0.35, ease:"back.out(2.4)"}, ${t});`);
    } else if (a.type === "pop") tl.push(`tl.fromTo("${a.el}", {opacity:0, scale:0.6, y:16}, {opacity:1, scale:1, y:0, duration:0.35, ease:"back.out(2.4)"}, ${t});`);
    if (a.type === "swap") {
      tl.push(`tl.to("${a.from}", {opacity:0, y:-24, duration:0.2, ease:"power2.in"}, ${t});`);
      tl.push(`tl.fromTo("${a.to}", {opacity:0, y:24}, {opacity:1, y:0, duration:0.3, ease:"back.out(2)"}, ${r3(t + 0.15)});`);
    }
    // {type:"terms", items:[…], word}: terms flash where the cards will sit, then leave with the line. Tease only the
    // FIRST pair (2 items) — the second pair stays a surprise for the topic switch. Use once per reel (ids term-0…3).
    if (a.type === "terms") a.items.forEach((txt, k) => {
      const id = `term-${k}`, t0 = r3(t + k * 0.14), rot = k % 2 ? 4 : -5;
      const x = L.slots[k % 2 ? "right" : "left"] + L.cardW / 2, y = (a.items.length <= 2 ? 560 : 500) + Math.floor(k / 2) * 190;
      fx.push(`<div id="${id}" class="clip term-flash" style="left:${x}px;top:${y}px" data-start="${t0}" data-duration="${r3(l.end - t0)}" data-track-index="6">${esc(txt)}</div>`);
      tl.push(`tl.fromTo("#${id}", {scale:0, opacity:0, rotation:${rot * 3}}, {scale:1, opacity:1, rotation:${rot}, duration:0.3, ease:"back.out(2.6)"}, ${t0});`);
      tl.push(`tl.to("#${id}", {scale:0.6, opacity:0, duration:0.22, ease:"power2.in"}, ${r3(l.end - 0.28)});`);
      cue("tap", t0);
    });
  });
  if (l.cta) {
    // CTA: the channel handle pulses so viewers see who to follow
    tl.push(`tl.to("#channel-badge", {scale:1.22, duration:0.18, yoyo:true, repeat:3, ease:"power2.out"}, ${r3(l.start + 0.2)});`);
    // icon for the CTA type (follow = +, like = thumbs-up) pops at the left of the handle
    tl.push(`tl.fromTo("#cta-icon", {scale:0, rotation:-25, opacity:0}, {scale:1, rotation:0, opacity:1, duration:0.4, ease:"back.out(3)"}, ${r3(l.start + 0.15)});`);
    tl.push(`tl.to("#cta-icon", {scale:1.2, duration:0.18, yoyo:true, repeat:3, ease:"power2.out"}, ${r3(l.start + 0.6)});`);
  }
});
lines.forEach((l) => {
  (l.sfx || []).forEach((k) => cue(k, l.start));
  if (!l.action) return;
  const t = r3(wordTime(l));
  if (S.actionSfx?.[l.action]) cue(S.actionSfx[l.action], t);
  if (l.action === "stamp-paid") {
    tl.push(`tl.fromTo("#stamp-paid", {scale:2.6, opacity:0, rotation:-4}, {scale:1, opacity:1, rotation:-14, duration:0.26, ease:"power4.in"}, ${t});`);
    tl.push(`tl.fromTo("#flash-receipt", {opacity:0.9}, {opacity:0, duration:0.35, ease:"power2.out", immediateRender:false}, ${r3(t + 0.26)});`);
    tl.push(`tl.fromTo("#card-receipt", {x:0}, {x:10, duration:0.05, yoyo:true, repeat:5, ease:"none"}, ${r3(t + 0.26)});`);
  }
  if (l.action === "deductions") {
    tl.push(`tl.to(["#ded-1","#ded-2","#ded-3"], {backgroundColor:"#ffe1e1", color:"#c62828", x:-8, duration:0.22, stagger:0.16, ease:"power2.out"}, ${t});`);
    tl.push(`tl.fromTo(["#ded-1","#ded-2","#ded-3"], {scale:1}, {scale:1.06, duration:0.1, yoyo:true, repeat:1, stagger:0.16}, ${t});`);
  }
  if (l.action === "deposit") {
    tl.push(`tl.fromTo("#notif-deposit", {y:-140, opacity:0}, {y:0, opacity:1, duration:0.45, ease:"back.out(1.6)"}, ${t});`);
    // green badge pops over the transaction list, then leaves before the next line (never sits on the balance text)
    tl.push(`tl.fromTo("#float-deposit", {y:30, opacity:0, scale:0.5}, {y:0, opacity:1, scale:1, duration:0.35, ease:"back.out(2.2)"}, ${r3(t + 0.2)});`);
    tl.push(`tl.to("#float-deposit", {opacity:0, y:-30, scale:0.9, duration:0.25, ease:"power2.in"}, ${r3(Math.min(t + 1.0, l.end - 0.3))});`);
  }
});

// ending sparkles — placed AROUND the sticker (left/right/top corners), never over the face
const last = lines[lines.length - 1];
const SPARKS = [[-330, -150], [-385, 30], [-300, 190], [330, -150], [385, 30], [300, 190], [-200, -250], [210, -255]];
SPARKS.forEach(([dx, dy], k) => {
  const x = W / 2 + dx, y = L.charTop + L.charH / 2 + dy;
  const id = `spark-${k}`;
  fx.push(`<svg id="${id}" class="clip spark" style="left:${r1(x - 30)}px;top:${r1(y - 30)}px" width="60" height="60" viewBox="-30 -30 60 60" data-start="${r3(last.start + 0.15 + k * 0.05)}" data-duration="${r3(total - last.start - 0.15 - k * 0.05)}" data-track-index="9"><path d="M0,-28 C4,-6 6,-4 28,0 C6,4 4,6 0,28 C-4,6 -6,4 -28,0 C-6,-4 -4,-6 0,-28Z" /></svg>`);
  tl.push(`tl.fromTo("#${id}", {scale:0, rotation:0}, {scale:${k % 2 ? 0.8 : 1.15}, rotation:90, duration:0.5, ease:"back.out(3)"}, ${r3(last.start + 0.15 + k * 0.05)});`);
});

// channel badge (fixed from frame 0 to the end, also in the thumbnail): avatar + handle in the caption font,
// "@knowledgeby" in arrow-orange and "joe" in ink black (parts come from general/brand/brand.json)
const CTA_ICON = {
  follow: `<circle r="34" /><path class="ink" d="M0,-17 V17 M-17,0 H17" />`,
  like: `<rect x="-35" y="-6" width="15" height="38" rx="3" /><path d="M-14,32 H17 Q25,32 27,24 L33,0 Q35,-12 24,-12 H9 L12,-25 Q14,-37 3,-37 Q-2,-37 -4,-31 L-14,-8 Z" />`,
};
if (BRAND?.handle) {
  const parts = BRAND.parts || [[BRAND.handle, "hot"]];
  fx.push(`<div id="channel-badge" class="clip channel-badge" data-start="0" data-duration="${total}" data-track-index="20">${
    BRAND.avatar ? `<img id="channel-avatar" src="general/brand/${BRAND.avatar}" alt="" />` : ""}<span class="cb-handle">${
    parts.map(([t, c]) => `<span class="cb-${c === "ink" ? "ink" : "hot"}">${esc(t)}</span>`).join("")}</span>${
    CTA_TYPE ? `<svg id="cta-icon" class="cta-icon" viewBox="-40 -40 80 80" width="84" height="84">${CTA_ICON[CTA_TYPE]}</svg>` : ""}</div>`);
}

// audio
voiceClips.forEach((v, i) => audio.push(`<audio id="voice-${i + 1}" src="assets/voice/script.mp3" data-start="${v.at}" data-media-start="${v.media}" data-duration="${v.dur}" data-volume="1" data-fade-in="${i ? 0.02 : 0}" data-fade-out="0.03" data-track-index="10"></audio>`));
// ---- sound mix: variants rotate per occurrence, optional quiet layers, tiny humanized timing/volume ----
// Sound durations are kept between builds (one ffprobe per new or changed file, not per file per build): the app
// rebuilds after every chat edit, and probing ~20 sounds each time was most of the build. Keyed by the real path +
// size + modified time, so a replaced sound is probed again.
const DUR_FILE = join(tmpdir(), "vfx-sfx-durations.json");
let durDisk = {}; try { durDisk = JSON.parse(readFileSync(DUR_FILE, "utf8")); } catch { durDisk = {}; }
let durDirty = false;
const durCache = {};
const durOf = (src) => {
  if (durCache[src] !== undefined) return durCache[src];
  const abs = join(HERE, src);
  let key = null;
  try { const st = statSync(abs); key = `${abs}|${st.size}|${Math.round(st.mtimeMs)}`; } catch { /* missing: ffprobe reports it */ }
  if (key && durDisk[key]) return (durCache[src] = durDisk[key]);
  try {
    durCache[src] = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", abs], { encoding: "utf8" }).trim()) || 1.2;
    if (key) { durDisk[key] = durCache[src]; durDirty = true; }
  } catch { console.warn(`⚠ missing sfx file ${src}`); durCache[src] = null; }
  return durCache[src];
};
const ctaL = lines.find((l) => l.cta);
if (ctaL && S.sfx.riser) { const rs = [].concat(S.sfx.riser)[0]; const d = durOf(rs.src) || 1.2; cue("riser", Math.max(0, ctaL.start - d + 0.08)); }
const seen = {};
const jitter = (k, n) => { let h = 2166136261; for (const ch of `${k}#${n}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h % 1000) / 1000; };
let ai = 0;
sfxCues.sort((a, b) => a.at - b.at).forEach((c) => {
  const def = S.sfx[c.key] ?? (c.key === "tap" ? S.sfx.pop : null);
  if (!def) { console.warn(`⚠ no sfx defined for "${c.key}" — skipped`); return; }
  const variants = [].concat(def); const n = (seen[c.key] = (seen[c.key] ?? -1) + 1);
  const v = variants[n % variants.length];
  const j = jitter(c.key, n);
  const at = r3(Math.max(0, c.at + j * 0.02));                 // 0–20ms drift
  const volMul = 0.92 + j * 0.14;                                // ±7% level
  [{ ...v, offset: 0 }, ...(v.layers || [])].forEach((layer, li) => {
    const d = durOf(layer.src); if (!d) return;
    const t = r3(at + (layer.offset || 0));
    if (t >= total) return;
    ai++;
    audio.push(`<audio id="sfx-${ai}-${c.key}${li ? "-l" + li : ""}" src="${layer.src}" data-start="${t}" data-duration="${r3(Math.min(d, total - t))}" data-volume="${r3(layer.volume * volMul)}" data-track-index="${11 + (ai % 4)}"></audio>`);
  });
});

// timeline edits from vfx Studio (overrides.json): moved clips + dropped media
const OV = applyOverrides(HERE, { els, fx, audio, tl, total });

// ---------- html ----------
const html = `<!doctype html>
<html lang="en" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <!-- GENERATED by build.mjs from script.json — edit those, then run: node build.mjs -->
    <script src="vendor/gsap.min.js"></script>
    <style>
      @font-face { font-family: "Patrick Hand"; src: url("general/fonts/PatrickHand-Regular.woff2") format("woff2"); }
      @font-face { font-family: "Fredoka"; font-weight: 600; src: url("general/fonts/Fredoka-SemiBold.woff2") format("woff2"); }
      @font-face { font-family: "Fredoka"; font-weight: 700; src: url("general/fonts/Fredoka-Bold.woff2") format("woff2"); }
      :root { --ink: #161616; --paper: #ffffff; --accent: #2f6bff; --hot: #ff4d2e; --mute: #6b7280; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: var(--paper); }
      #root { position: relative; width: 100%; height: 100%; font-family: "Fredoka", sans-serif; color: var(--ink); }

      .bg { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; object-fit: cover; object-position: 50% 0; transform-origin: 50% 40%; z-index: 0; }
      /* mini CTA chips — Follow: avatar + handle, + turns into a check; Like: orange button, heart fills */
      .mini-cta { position: absolute; left: 0; right: 0; display: flex; justify-content: center; z-index: 22; }
      .mc-pill { display: flex; align-items: center; gap: 22px; height: 150px; box-sizing: border-box; padding: 0 44px 0 16px;
                 background: #fff; border: 5px solid var(--ink); border-radius: 999px; box-shadow: 8px 8px 0 var(--ink); }
      .mc-av { position: relative; width: 112px; height: 112px; flex: none; }
      .mc-av img { width: 112px; height: 112px; border-radius: 50%; box-sizing: border-box; border: 6px solid var(--hot);
                   object-fit: cover; display: block; background: #fff; }
      .mc-rip { position: absolute; right: -10px; bottom: -10px; width: 62px; height: 62px; border-radius: 50%; background: var(--hot); opacity: 0; }
      .mc-spark { position: absolute; left: 49px; top: 49px; width: 14px; height: 14px; border-radius: 50%; background: var(--hot); opacity: 0; }
      .mc-badge { position: absolute; right: -6px; bottom: -6px; width: 46px; height: 46px; border-radius: 50%; border: 4px solid #fff;
                  display: flex; align-items: center; justify-content: center; }
      .mc-badge path { fill: none; stroke: #fff; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
      .mc-plus { background: var(--hot); }
      .mc-check { background: var(--ink); opacity: 0; }
      .mc-name { font: 58px/1 "Patrick Hand", cursive; white-space: nowrap; }
      .mc-ink { color: var(--ink); } .mc-hot { color: var(--hot); }
      .mc-likewrap { position: relative; }
      .mc-like { display: flex; align-items: center; gap: 18px; height: 130px; box-sizing: border-box; padding: 0 50px 0 40px;
                 background: var(--hot); border: 5px solid var(--ink); border-radius: 999px; box-shadow: 8px 8px 0 var(--ink); }
      .mc-hic { position: relative; width: 76px; height: 76px; flex: none; }
      .mc-heart { position: absolute; inset: 0; width: 76px; height: 76px; overflow: visible; }
      .mc-heart path { stroke: #fff; stroke-width: 2.4; stroke-linejoin: round; }
      .mc-fill path { fill: #fff; }
      .mc-fill { transform: scale(0); }
      .mc-lrip { position: absolute; left: 0; top: 0; width: 76px; height: 76px; border-radius: 50%; background: #fff; opacity: 0; }
      .mc-dot { position: absolute; left: 30px; top: 30px; width: 16px; height: 16px; border-radius: 50%; background: #fff; opacity: 0; }
      .mc-ltxt { position: relative; width: 170px; height: 60px; font: 600 58px/60px "Fredoka", sans-serif; color: #fff; }
      .mc-ltxt span { position: absolute; left: 0; top: 0; white-space: nowrap; }
      .mc-liked { opacity: 0; }
      .mc-plus1 { position: absolute; left: 100%; top: 34px; margin-left: 22px; font: 600 54px/1 "Fredoka", sans-serif; color: var(--hot);
                  -webkit-text-stroke: 2px var(--ink); opacity: 0; }
      .caption { position: absolute; left: 50px; right: 50px; top: ${L.captionTop}px; height: 110px; text-align: center; white-space: nowrap;
                 font: 80px/110px "Patrick Hand", cursive; color: var(--ink); z-index: 20;
                 /* paper-coloured halo: the arrow from the fingertip passes cleanly behind the words */
                 text-shadow: 0 0 6px var(--paper), 0 0 6px var(--paper), 0 0 10px var(--paper), 0 0 10px var(--paper); }

      .card-wrap { position: absolute; top: ${L.cardTop}px; width: ${L.cardW}px; height: ${L.labelH + L.cardH}px; transform-origin: 50% 70%; z-index: 2; }
      .card-label { height: ${L.labelH}px; text-align: center; white-space: nowrap; font: 74px/96px "Patrick Hand", cursive; padding-bottom: 16px; box-sizing: border-box; }
      .card { position: relative; width: ${L.cardW}px; height: ${L.cardH}px; border: 5px solid var(--ink); border-radius: 30px;
              box-shadow: 10px 10px 0 var(--ink); overflow: hidden; background: #f3f4f6; }

      .doc { position: absolute; inset: 22px; background: #fff; border-radius: 14px; padding: 22px 24px; font-size: 22px;
             box-shadow: 0 2px 0 #e5e7eb, 0 10px 24px rgba(0,0,0,.08); }
      .doc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
      .brand { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 20px; color: var(--mute); }
      .brand i { width: 22px; height: 22px; border-radius: 6px; background: var(--accent); display: inline-block; }
      .doc-title { font-weight: 700; font-size: 30px; letter-spacing: .04em; color: var(--accent); }
      .meta { color: var(--mute); font-size: 19px; line-height: 1.5; margin-bottom: 14px; }
      .meta b { color: var(--ink); }
      .rows div, .ded, .gross-row, .net-row { display: flex; justify-content: space-between; padding: 9px 10px; border-radius: 8px; }
      .rows div { border-bottom: 2px solid #f0f0f0; }
      .due { margin-top: 18px; background: #eef3ff; border-radius: 14px; padding: 16px 18px; }
      .due .lbl { color: var(--mute); font-size: 19px; } .due .amt { font-weight: 700; font-size: 52px; color: var(--ink); }
      .due .sub { font-size: 19px; color: #b45309; font-weight: 600; }
      .pill { position: absolute; right: 22px; bottom: 22px; font-weight: 700; font-size: 18px; padding: 6px 14px; border-radius: 999px; }
      .pill.unpaid { background: #fff1d6; color: #b45309; }

      .paper-wrap { position: absolute; inset: 0; display: flex; justify-content: center; padding-top: 26px; background: #eceff3; }
      .paper { width: 300px; height: 500px; background: #fff; padding: 22px 22px 0; font: 600 19px/1.35 "Courier New", monospace;
               clip-path: polygon(0 0,100% 0,100% 96%,94% 100%,88% 96%,82% 100%,76% 96%,70% 100%,64% 96%,58% 100%,52% 96%,46% 100%,40% 96%,34% 100%,28% 96%,22% 100%,16% 96%,10% 100%,4% 96%,0 100%); }
      .r-brand { text-align: center; font-weight: 700; } .r-title { text-align: center; font-size: 30px; font-weight: 700; margin: 6px 0; }
      .r-date { text-align: center; color: var(--mute); font-size: 16px; }
      .dash { border-top: 3px dashed #c7c7c7; margin: 14px 0; }
      .r-row { display: flex; justify-content: space-between; margin: 6px 0; }
      .r-row.total { font-size: 26px; font-weight: 700; } .r-row.small { font-size: 14px; color: #15803d; }
      .r-thanks { text-align: center; margin-top: 22px; color: var(--mute); }
      .stamp { position: absolute; top: 250px; left: 50%; margin-left: -135px; width: 270px; text-align: center;
               font: 700 92px/1 "Fredoka", sans-serif; color: #dc2626; border: 9px solid #dc2626; border-radius: 18px;
               padding: 10px 0 6px; opacity: 0; mix-blend-mode: multiply; }
      .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }

      .stub .gross-row { background: #fff4c2; font-weight: 700; font-size: 28px; margin: 6px 0 10px; }
      .ded-title { color: var(--mute); font-size: 18px; margin: 4px 10px; text-transform: uppercase; letter-spacing: .08em; }
      .ded { font-size: 21px; margin: 4px 0; transform-origin: 0 50%; }
      .net-row { border-top: 3px solid #f0f0f0; margin-top: 12px; padding-top: 14px; color: var(--mute); font-weight: 600; }

      .phone-wrap { position: absolute; inset: 0; display: flex; justify-content: center; padding-top: 24px; background: #e8f5ee; }
      .phone { position: relative; width: 270px; height: 540px; border-radius: 40px; background: #0f172a; border: 8px solid #0f172a;
               overflow: hidden; color: #fff; padding: 64px 20px 0; }
      .phone::before { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg,#1e3a8a,#0f172a 55%); }
      .phone > * { position: relative; }
      .notch { position: absolute; top: 10px; left: 50%; margin-left: -45px; width: 90px; height: 22px; border-radius: 12px; background: #000; z-index: 2; }
      .notif { position: absolute; top: 40px; left: 12px; right: 12px; z-index: 3; display: flex; gap: 10px; align-items: center;
               background: #fff; color: var(--ink); border-radius: 16px; padding: 10px 12px; box-shadow: 0 8px 20px rgba(0,0,0,.35); opacity: 0; }
      .n-ico { width: 36px; height: 36px; border-radius: 10px; background: #16a34a; color: #fff; font-weight: 700; font-size: 22px;
               display: flex; align-items: center; justify-content: center; flex: none; }
      .n-t { font-weight: 700; font-size: 16px; } .n-a { font-size: 14px; color: #15803d; font-weight: 600; }
      .app-name { font-weight: 700; font-size: 20px; opacity: .8; margin-top: 30px; }
      .bal-lbl { margin-top: 22px; font-size: 15px; opacity: .7; } .bal { font-weight: 700; font-size: 44px; }
      .tx { margin-top: 22px; background: rgba(255,255,255,.08); border-radius: 14px; padding: 8px 12px; font-size: 14px; }
      .tx-row { display: flex; align-items: center; gap: 8px; padding: 9px 0; border-bottom: 1px solid rgba(255,255,255,.08); }
      .tx-row span:nth-child(2) { flex: 1; } .tx-row b { font-weight: 600; }
      .dot { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; } .dot.in { background: #22c55e; }
      .float-amt { position: absolute; left: 50%; top: 360px; width: 220px; margin-left: -110px; text-align: center;
                   font: 700 44px/1 "Fredoka", sans-serif; color: #fff; background: #16a34a; border: 4px solid #fff;
                   border-radius: 999px; padding: 12px 0 10px; box-shadow: 0 8px 20px rgba(0,0,0,.35); opacity: 0; z-index: 5; }
      .term-flash { position: absolute; width: 440px; margin-left: -220px; text-align: center; white-space: nowrap; font: 72px/1.4 "Patrick Hand", cursive;
                    background: #fff; border: 5px solid var(--ink); border-radius: 26px; box-shadow: 8px 8px 0 var(--ink); z-index: 6; }

      .channel-badge { position: absolute; left: 50%; top: ${L.badgeTop}px; height: ${L.badgeH}px; transform: translateX(-50%);
               display: flex; align-items: center; gap: 16px; white-space: nowrap; z-index: 30; }
      .channel-badge img { width: ${L.badgeH}px; height: ${L.badgeH}px; border-radius: 50%; border: 4px solid var(--ink); background: #ffe600; }
      .cb-handle { font: 70px/1 "Patrick Hand", cursive; letter-spacing: .01em; padding-top: 6px; }
      .cb-hot { color: var(--hot); } .cb-ink { color: var(--ink); }
      .cta-icon { position: absolute; right: 100%; top: 0; margin-right: 18px; opacity: 0; overflow: visible; }
      .cta-icon circle, .cta-icon path, .cta-icon rect { fill: var(--hot); stroke: var(--ink); stroke-width: 5; stroke-linejoin: round; }
      .cta-icon path.ink { fill: none; stroke: #fff; stroke-width: 9; stroke-linecap: round; }
      .later { opacity: 0; }
      .neg { color: #c62828; } .pos { color: #15803d; }
      .bc-wrap { position: absolute; inset: 0; padding: 26px 22px; background: #eef1f5; }
      .bankcard { position: relative; height: 236px; border-radius: 22px; padding: 20px 24px; color: #fff;
                  box-shadow: 0 12px 24px rgba(0,0,0,.25); font-weight: 600; }
      .bankcard.debit { background: linear-gradient(135deg, #2f6bff, #1e3a8a); }
      .bankcard.credit { background: linear-gradient(135deg, #1f1f1f, #4a3b12); }
      .bc-top { display: flex; justify-content: space-between; font-size: 22px; }
      .bc-top b { font-weight: 700; letter-spacing: .12em; font-size: 22px; color: #ffd84d; }
      .chip { display: block; width: 58px; height: 44px; margin-top: 22px; border-radius: 9px; background: linear-gradient(135deg,#f6d77a,#c9a227); }
      .bc-num { margin-top: 20px; font-size: 30px; letter-spacing: .12em; }
      .bc-name { margin-top: 6px; font-size: 18px; opacity: .8; letter-spacing: .15em; }
      .acct { margin-top: 20px; background: #fff; border-radius: 16px; padding: 16px 18px; height: 222px; position: relative; }
      .acct-lbl { color: var(--mute); font-size: 19px; }
      .acct-bal { position: relative; height: 62px; font-weight: 700; font-size: 46px; margin-top: 6px; }
      .acct-bal > span[id] { position: absolute; left: 0; top: 0; }
      .acct-bal .owe-lbl { font-size: 24px; color: var(--mute); font-weight: 600; margin-right: 8px; }
      #credit-owe-old, #credit-owe-new { left: 132px !important; }
      .acct-row { display: flex; justify-content: space-between; font-size: 22px; margin-top: 16px; padding: 10px 12px; background: #fff3f3; border-radius: 10px; }
      .due-pill { display: inline-block; margin-top: 18px; font-weight: 700; font-size: 22px; color: #b45309; background: #fff1d6; border-radius: 999px; padding: 8px 16px; }
      .big-bal { position: relative; height: 70px; font-weight: 700; font-size: 54px; margin: 6px 0 12px; }
      .big-bal > span[id] { position: absolute; left: 0; top: 0; }
      .rows b { font-weight: 700; }
      .jar { height: 26px; border-radius: 999px; background: #e7f6ec; overflow: hidden; margin: 18px 0 20px; }
      .jar-fill { width: 64%; height: 100%; background: linear-gradient(90deg,#22c55e,#16a34a); }
      .interest { display: inline-block; font-weight: 700; font-size: 36px; color: #fff; background: #16a34a; border-radius: 999px; padding: 10px 22px; }
      .biz { font-size: 31px; }
      .biz .doc-head { margin-bottom: 10px; }
      .biz .brand { font-size: 22px; }
      .biz .doc-title { font-size: 26px; }
      .biz .meta { font-size: 23px; margin-bottom: 8px; }
      .biz .rows div { padding: 12px 6px; align-items: center; }
      .biz .rows b { font-size: 33px; }
      .biz .exp span small { display: block; font-size: 19px; color: var(--mute); font-weight: 400; }
      .tot-box { margin-top: 20px; background: #eef3ff; border-radius: 16px; padding: 14px 18px; transform-origin: 50% 50%; }
      .tot-box.green { background: #e7f6ec; } .tot-box.red { background: #fdecec; }
      .tot-box .lbl { color: var(--mute); font-size: 23px; font-weight: 600; }
      .tot-box .amt { font-weight: 700; font-size: 62px; line-height: 72px; height: 72px; display: inline-block; border-radius: 10px; padding: 0 6px; margin-left: -6px; transform-origin: 0 50%; }
      .amt.swap { position: relative; display: block; } .amt.swap > span { position: absolute; left: 6px; top: 0; }
      #rev-total, #pr-exp, #gp-sales { transform-origin: 30% 50%; }
      .recap-tile { position: absolute; width: ${L.cardW}px; height: 270px; background: #fff; border: 5px solid var(--ink);
                    border-radius: 30px; box-shadow: 10px 10px 0 var(--ink); padding: 34px 32px; z-index: 3; }
      .rt-term { font: 88px/1 "Patrick Hand", cursive; color: var(--ink); }
      .recap-tile.solo { width: 800px; height: 330px; padding: 44px 48px; }
      .solo .rt-term { font-size: 104px; } .solo .rt-eq { font-size: 64px; margin-top: 30px; white-space: nowrap; }
      .solo .rt-check { width: 84px; height: 84px; font-size: 52px; line-height: 84px; right: 34px; top: 34px; }
      .recap-tile.has-art { height: 620px; padding: 44px 48px; }
      .rt-art { width: 694px; height: 300px; border: 4px solid var(--ink); border-radius: 20px; overflow: hidden; margin-bottom: 20px; }
      .rt-art svg { display: block; width: 100%; height: 100%; overflow: hidden; }
      .rt-art .draw { fill: none; stroke: var(--ink); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
      .has-art .rt-check { top: 374px; } .has-art .rt-eq { font-size: 56px; margin-top: 22px; }
      .rt-eq { font: 600 38px/1.2 "Fredoka", sans-serif; color: var(--hot); margin-top: 18px; }
      .rt-check { position: absolute; right: 26px; top: 22px; width: 64px; height: 64px; border-radius: 50%; background: #16a34a;
                  color: #fff; font: 700 40px/64px "Fredoka", sans-serif; text-align: center; }
      .gcard { position: absolute; inset: 0; background: #fff; display: flex; flex-direction: column; }
      .g-top { height: 220px; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center;
               background: color-mix(in srgb, var(--c) 13%, #fff); border-bottom: 5px solid var(--ink); }
      .g-big { font: 700 150px/1 "Fredoka", sans-serif; color: var(--c); white-space: nowrap; }
      .g-top.art { height: 290px; }
      .g-art svg { display: block; width: 420px; height: 260px; overflow: hidden; }
      .g-art .draw, .intro-scene .draw { fill: none; stroke: var(--ink); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
      .intro-scene { position: absolute; left: 60px; top: 230px; width: 960px; height: 640px; border: 5px solid var(--ink); border-radius: 30px;
                     box-shadow: 10px 10px 0 var(--ink); overflow: hidden; background: #fff; transform-origin: 50% 60%; z-index: 2; }
      .intro-scene svg { display: block; width: 950px; height: 630px; overflow: hidden; }
      .hook-title { position: absolute; left: 60px; top: 40px; width: 960px; height: 184px; display: flex; align-items: center; justify-content: center;
                    text-align: center; text-wrap: balance; font-family: "Fredoka", sans-serif; font-weight: 700; line-height: 0.98; letter-spacing: -0.01em;
                    color: var(--ink); z-index: 3; transform-origin: 50% 50%; }
      .hook-txt { display: block; max-width: 960px; }   /* one block: the words wrap as text, not as flex items */
      .hook-title em { font-style: normal; color: var(--hot); display: inline-block; transform-origin: 50% 70%; }
      .g-sub { font: 600 27px/1.2 "Fredoka", sans-serif; color: var(--mute); margin-top: 10px; text-align: center; padding: 0 16px; }
      .g-facts { padding: 6px 24px 18px; }
      .gcard.f3 .g-top.art { height: 260px; } .gcard.f3 .g-art svg { width: 365px; height: 226px; }
      .gcard.f3 .g-fact { padding: 7px 8px 6px; } .gcard.f3 .g-fact span { font-size: 24px; } .gcard.f3 .g-fact b { font-size: 42px; }
      .g-slot { display: grid; border-bottom: 2px solid #f0f0f0; }
      .g-slot:last-child { border-bottom: 0; }
      .g-slot > .g-fact { grid-area: 1 / 1; }
      .g-fact { padding: 10px 8px 8px; transform-origin: 50% 50%; border-radius: 10px; }
      .gcard .g-ph b { color: var(--hot); }   /* brand: "?" marks are orange */
      .g-fact span { display: block; font: 600 27px/1.15 "Fredoka", sans-serif; color: var(--mute); }
      .g-fact b { display: block; font: 700 54px/1.05 "Fredoka", sans-serif; color: var(--ink); white-space: nowrap; }
      .reaction { position: absolute; transform-origin: 50% 100%; z-index: 10; }
      .arrow { position: absolute; left: 0; top: 0; z-index: 15; overflow: visible; pointer-events: none; }
      .arrow path { fill: none; stroke: var(--hot); stroke-width: 11; stroke-linecap: round; stroke-linejoin: round; }
      .qmark { position: absolute; width: 120px; height: 140px; margin-left: -60px; text-align: center;
               font: 140px/140px "Patrick Hand", cursive; color: var(--hot); z-index: 12; }
      .spark { position: absolute; z-index: 12; overflow: visible; }
      .spark path { fill: #ffc400; stroke: var(--ink); stroke-width: 3; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${W}" data-height="${H}">
      ${els.join("\n      ")}
      ${fx.join("\n      ")}
      ${audio.join("\n      ")}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      ${tl.join("\n      ")}
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
writeFileSync(join(HERE, "index.html"), html);
if (durDirty) try { writeFileSync(DUR_FILE, JSON.stringify(durDisk)); } catch { /* cache only */ }
console.log(`✓ index.html  ${total.toFixed(1)}s  bg: ${BG || "none"}  cta: ${CTA_TYPE || "none"} "${S.lines.find((l) => l.cta)?.text || ""}"  ${hasVoice ? "(synced to voice)" : "(ESTIMATED timing, no voice yet)"}  · ${lines.length} lines · ${sfxCues.length} sfx${OV.moved || OV.added ? `  · overrides: ${OV.moved} moved, ${OV.added} added` : ""}`);
