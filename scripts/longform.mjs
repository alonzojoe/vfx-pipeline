#!/usr/bin/env node
// Long-forms: one 16:9 video (1920×1080) made from finished reels, each one a chapter (spec 0005, docs/long-form.md).
// A long-form's own build.mjs and make.sh (copied from hyperframes/_longform/) call into this file.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { execFileSync } from "node:child_process";

const r3 = (n) => Math.round(n * 1000) / 1000;
const num = (tag, attr) => Number((tag.match(new RegExp(`${attr}="([\\d.]+)"`)) || [])[1]);

/** Where line i of a reel starts on the reel's clock (its first word), or null: the take's words are the lines' words
 *  in order, and the reel's voice clips map take time to reel time. */
function lineStart({ html, script, take }) {
  const clips = [...html.matchAll(/<audio id="voice-\d+"[^>]*>/g)].map(([t]) =>
    ({ start: num(t, "data-start"), from: num(t, "data-media-start"), dur: num(t, "data-duration") }));
  return (i) => {
    const before = script.lines.slice(0, i).reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0);
    const first = take.words[before];
    const clip = first && clips.find((c) => first.start >= c.from && first.start < c.from + c.dur);
    return clip ? clip.start + first.start - clip.from : null;
  };
}

/** Where a reel's chapter stops: a moment before the first word of its call to follow or like, on the reel's clock.
 *  The call is the last line, so its words are the take's last words. */
export function chapterEnd({ html, script, take }) {
  const total = num(html.match(/data-composition-id="main"[^>]*/)[0], "data-duration");
  const i = script.lines.findIndex((l) => l.cta);
  const at = i < 0 ? null : lineStart({ html, script, take })(i);
  return at == null ? total : r3(at - 0.15);
}

/** The parts of a reel its chapter keeps, [[from, to], …] on the reel's clock: up to its closing call, without any
 *  call in the middle (a ctaChip line), so the long-form asks to follow once, at its end. */
export function chapterCuts({ html, script, take }) {
  const end = chapterEnd({ html, script, take }), at = lineStart({ html, script, take });
  const keep = [];
  let from = 0;
  script.lines.forEach((l, i) => {
    if (!l.ctaChip || l.cta) return;
    const a = at(i), b = i + 1 < script.lines.length ? at(i + 1) : null;
    if (a == null) return;
    keep.push([from, r3(Math.max(0, a - 0.15))]);
    from = b == null ? end : r3(b - 0.15);
  });
  keep.push([from, end]);
  return keep.filter(([a, b]) => b - a > 0.05);
}

/** A YouTube timestamp: m:ss, or h:mm:ss from an hour on (seconds rounded down, as YouTube reads them). */
const stamp = (s) => {
  const t = Math.floor(s + 1e-6), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** The long-form's order: intro card, each chapter's title card then its reel, outro; and the chapter list for the
 *  description. Chapter i starts at its title card, the first at 0:00 so the intro belongs to it. */
export function timeline({ chapters, intro, bridges, outro }) {
  const parts = [];
  let at = 0;
  const add = (kind, dur, chapter) => { parts.push({ kind, ...(chapter === undefined ? {} : { chapter }), start: r3(at), end: r3(at + dur) }); at = r3(at + dur); };
  add("intro", intro);
  chapters.forEach((c, i) => { add("card", bridges[i], i); add("chapter", c.dur, i); });
  add("outro", outro);
  const list = chapters.map((c, i) => `${stamp(i ? parts.find((p) => p.kind === "card" && p.chapter === i).start : 0)} ${c.title}\n`).join("");
  return { parts, total: at, list };
}

const words = (t) => String(t || "").split(/\s+/).filter(Boolean);
// card padding around its line, and clip padding around the words: a line ends, the next card's line starts ≈0.65 s later
const LEAD = 0.2, TAIL = 0.3, BEFORE = 0.05, AFTER = 0.1;

/** What the long-form's voice says, in order: the intro, a bridge per chapter, the creator's take, the last line. */
export const spokenText = (lines) => [lines.intro, ...(lines.bridges || []), lines.creator, lines.outro].filter(Boolean).join(" ");

/** Each card's clip of the one take: { from (take time), dur, card (the card's length), words (times from the clip start) }.
 *  The creator's take and the last line share the outro card. null when there is no take yet. */
export function spoken(lines, take) {
  if (!take?.words?.length) return null;
  let i = 0;
  const next = (text) => { const n = words(text).length, ws = take.words.slice(i, i + n); i += n; return ws; };
  const clip = (ws) => {
    if (!ws.length) return null;
    const from = r3(Math.max(0, ws[0].start - BEFORE)), dur = r3(ws[ws.length - 1].end + AFTER - from);
    return { from, dur, card: r3(LEAD + dur + TAIL), words: ws.map((w) => ({ word: w.word, start: r3(w.start - from), end: r3(w.end - from) })) };
  };
  const intro = clip(next(lines.intro));
  const bridges = (lines.bridges || []).map((b) => clip(next(b)));
  const outro = clip([...next(lines.creator), ...next(lines.outro)]);
  return { intro, bridges, outro };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const COLORS = { blue: "#2f6bff", orange: "#ff4d2e", green: "#16a34a", red: "#c62828", ink: "#161616" };   // the reels' card colours
const W = 1920, H = 1080;
// the reel as a 9:16 card in the middle; the chapter's notes on both sides; the handle bottom left on every frame
const L = { reelW: 540, reelH: 960, reelTop: 60, sideW: 520, left: 80, right: W - 80 - 520 };
L.reelLeft = (W - L.reelW) / 2;

/** The long-form's page: one paused GSAP timeline, every clip timed from `timeline()`. */
export function page({ title, chapters, t, brand, background, said, creator }) {
  const hot = brand?.colors?.hot || COLORS.orange;
  const handle = (brand?.parts || [[brand?.handle || "", "hot"]]).map(([s, c]) => `<span class="${c === "ink" ? "ink" : "hot"}">${esc(s)}</span>`).join("");
  const vs = (c, pair) => `${esc(c.cards?.[pair.left]?.label ?? pair.left)} <i>vs</i> ${esc(c.cards?.[pair.right]?.label ?? pair.right)}`;
  const clip = (id, cls, start, end, inner, style = "") =>
    `<div id="${id}" class="clip ${cls}" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="${cls === "handle" ? 9 : cls === "card" ? 3 : 2}"${style ? ` style="${style}"` : ""}>${inner}</div>`;
  const els = [], tl = [];
  // a card's line: its clip of the take, LEAD s into the card, and captions of up to 4 words on the spoken words
  const say = (id, part, line) => {
    if (!line) return;
    const at = r3(part.start + LEAD);
    els.push(`<audio id="say-${id}" src="assets/voice/script.mp3" data-start="${at}" data-media-start="${line.from}" data-duration="${line.dur}" data-volume="1" data-fade-in="0.02" data-fade-out="0.05" data-track-index="5"></audio>`);
    const groups = [];
    for (const w of line.words) {
      const g = groups[groups.length - 1];
      if (!g || g.words.length >= 4 || /[.?!,:;]$/.test(g.words[g.words.length - 1].word)) groups.push({ words: [w] });
      else g.words.push(w);
    }
    groups.forEach((g, k) => {
      const start = r3(at + g.words[0].start), end = r3(k + 1 < groups.length ? at + groups[k + 1].words[0].start : Math.min(part.end, at + line.dur + 0.3));
      els.push(`<div id="cap-${id}-${k + 1}" class="clip caption" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="6">${esc(g.words.map((w) => w.word).join(" "))}</div>`);
    });
  };
  if (background) els.push(`<img id="bg" class="clip bg" src="general/background/${esc(background)}" alt="" data-start="0" data-duration="${t.total}" data-track-index="0" />`);

  for (const p of t.parts) {
    if (p.kind === "intro") {
      // each reel's frame 0 is a cover already: the long-form's cover is the title over a row of them
      const covers = chapters.map((c, i) => `<figure><img id="cover-${i + 1}" src="assets/chapters/${esc(c.reel)}.jpg" alt="" /><figcaption><b>${i + 1}</b></figcaption></figure>`).join("");
      els.push(clip("intro", "card", p.start, p.end, `<div class="inner"><h1>${esc(title)}</h1><div class="covers">${covers}</div></div>`));
      say("intro", p, said?.intro);
      // no entrance: frame 0 is the cover the feed shows, so the title and every chapter are on it already
    } else if (p.kind === "card") {
      const c = chapters[p.chapter], n = p.chapter + 1;
      const pairs = Object.values(c.pairs || {}).map((pr) => `<li>${vs(c, pr)}</li>`).join("");
      els.push(clip(`card-${n}`, "card", p.start, p.end, `<div class="inner"><p class="num">Chapter ${n}</p><h2>${esc(c.title)}</h2><ul>${pairs}</ul></div>`));
      tl.push(`tl.from("#card-${n} .inner", { y: 50, opacity: 0, duration: 0.45, ease: "back.out(1.6)" }, ${r3(p.start)});`);
      say(`card-${n}`, p, said?.bridges?.[p.chapter]);
    } else if (p.kind === "chapter") {
      const c = chapters[p.chapter], n = p.chapter + 1;
      // one clip per kept part of the reel, back to back (a cut-out call in the middle makes two)
      let at = p.start;
      (c.cuts || [[0, p.end - p.start]]).forEach(([from, to], k) => {
        els.push(`<video id="chapter-${n}${k ? `-${k + 1}` : ""}" class="clip reel" src="assets/chapters/${esc(c.reel)}.mp4" data-start="${r3(at)}" data-media-start="${r3(from)}" data-duration="${r3(to - from)}" data-has-audio="true" data-track-index="${1 + (k % 2)}"></video>`);
        at += to - from;
      });
      const dots = chapters.map((_, i) => `<span class="${i === p.chapter ? "on" : i < p.chapter ? "done" : ""}"></span>`).join("");
      const pairs = Object.values(c.pairs || {}).map((pr) => `<li>${vs(c, pr)}</li>`).join("");
      els.push(clip(`side-${n}`, "side", p.start, p.end, `<p class="num">Chapter ${n} of ${chapters.length}</p><h3>${esc(c.title)}</h3><ul>${pairs}</ul><div class="dots">${dots}</div>`, `left:${L.left}px`));
      const facts = Object.values(c.cards || {}).filter((k) => k.facts?.length).map((k) =>
        `<div class="fcard"><p style="color:${esc(COLORS[k.color] || k.color || COLORS.blue)}">${esc(k.label)}</p>${k.facts.map(([l, v]) => `<div class="fact"><b>${esc(l)}</b>${esc(v)}</div>`).join("")}</div>`).join("");
      if (facts) els.push(clip(`facts-${n}`, "side", p.start, p.end, `<p class="num">The facts</p>${facts}`, `left:${L.right}px`));
      tl.push(`tl.from("#chapter-${n}", { scale: 0.9, opacity: 0, duration: 0.4, ease: "power2.out" }, ${p.start});`);
      tl.push(`tl.from(${JSON.stringify(facts ? [`#side-${n}`, `#facts-${n}`] : [`#side-${n}`])}, { y: 30, opacity: 0, duration: 0.4, stagger: 0.1 }, ${r3(p.start + 0.1)});`);
    } else if (p.kind === "outro") {
      const take = creator ? `<div class="tile"><p class="num">My take</p><p class="take">${esc(creator.replace(/^my take:\s*/i, ""))}</p></div>` : "";
      els.push(clip("outro", "card", p.start, p.end, `<div class="inner">${take}<h2>Thanks for watching</h2><p class="follow">Follow <span class="big">${handle}</span> for a new one every day</p></div>`));
      tl.push(`tl.from("#outro .inner", { scale: 0.9, opacity: 0, duration: 0.45, ease: "back.out(1.6)" }, ${p.start});`);
      say("outro", p, said?.outro);
    }
  }
  els.push(clip("handle", "handle", 0, t.total, handle));

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <script src="vendor/gsap.min.js"></script>
    <style>
      @font-face { font-family: "Patrick Hand"; src: url("general/fonts/PatrickHand-Regular.woff2") format("woff2"); }
      @font-face { font-family: "Fredoka"; font-weight: 600; src: url("general/fonts/Fredoka-SemiBold.woff2") format("woff2"); }
      @font-face { font-family: "Fredoka"; font-weight: 700; src: url("general/fonts/Fredoka-Bold.woff2") format("woff2"); }
      :root { --ink: ${esc(brand?.colors?.ink || COLORS.ink)}; --hot: ${esc(hot)}; --mute: #6b7280; }
      * { box-sizing: border-box; }
      html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #fff; }
      #root { position: relative; width: 100%; height: 100%; font-family: "Fredoka", sans-serif; color: var(--ink); }
      .clip { position: absolute; }
      .bg { left: -2%; top: -2%; width: 104%; height: 104%; object-fit: cover; }
      .reel { left: ${L.reelLeft}px; top: ${L.reelTop}px; width: ${L.reelW}px; height: ${L.reelH}px; border-radius: 28px;
              border: 6px solid var(--ink); box-shadow: 14px 14px 0 var(--ink); background: #fff; object-fit: cover; }
      .side { top: ${L.reelTop + 20}px; width: ${L.sideW}px; }
      .num { margin: 0 0 12px; font: 400 44px "Patrick Hand"; color: var(--hot); }
      .side h3 { margin: 0 0 26px; font-size: 54px; line-height: 1.08; font-weight: 700; }
      .side ul, .card ul { list-style: none; margin: 0; padding: 0; }
      .side li { font: 400 46px "Patrick Hand"; margin: 0 0 10px; }
      i { font-style: normal; color: var(--mute); }
      .dots { display: flex; gap: 14px; margin-top: 40px; }
      .dots span { width: 26px; height: 26px; border-radius: 50%; border: 4px solid var(--ink); background: #fff; }
      .dots span.done { background: var(--ink); } .dots span.on { background: var(--hot); }
      .fcard { background: #fff; border: 5px solid var(--ink); border-radius: 22px; box-shadow: 8px 8px 0 var(--ink); padding: 14px 22px; margin: 0 0 22px; }
      .fcard p { margin: 0 0 4px; font: 400 42px "Patrick Hand"; }
      .fact { display: flex; justify-content: space-between; gap: 16px; font-size: 26px; font-weight: 600; padding: 6px 0; border-top: 2px dashed #ddd; }
      .fact b { color: var(--mute); font-weight: 600; }
      .card { left: 0; top: 0; width: ${W}px; height: ${H}px; display: flex; align-items: center; justify-content: center; text-align: center; }
      .card h1 { margin: 0 0 40px; font-size: 120px; line-height: 1.02; max-width: 1500px; }
      .card h2 { margin: 0 0 30px; font-size: 104px; line-height: 1.04; max-width: 1500px; }
      .card .num { font-size: 70px; }
      .card li { font: 400 60px "Patrick Hand"; margin: 6px 0; }
      .covers { display: flex; justify-content: center; gap: 34px; }
      .covers figure { margin: 0; position: relative; }
      .covers img { display: block; width: ${Math.min(300, Math.floor(1720 / Math.max(1, chapters.length)) - 34)}px; aspect-ratio: 9 / 16; object-fit: cover;
                    border: 6px solid var(--ink); border-radius: 22px; box-shadow: 10px 10px 0 var(--ink); background: #fff; }
      .covers figcaption b { position: absolute; left: -18px; top: -18px; width: 64px; height: 64px; border-radius: 50%; background: var(--hot);
                             color: #fff; border: 5px solid var(--ink); font: 700 36px/54px "Fredoka"; }
      /* the cover: the title on a thick orange band, like a thumbnail, over the reels' own busiest frames */
      #intro h1 { display: inline-block; font-size: 96px; color: #fff; background: var(--hot); padding: 14px 54px 20px; margin-bottom: 54px;
                  border: 7px solid var(--ink); border-radius: 30px; box-shadow: 14px 14px 0 var(--ink); transform: rotate(-1.5deg); }
      .card ol { list-style: none; margin: 0; padding: 0; display: inline-block; text-align: left; }
      .card ol b { display: inline-block; width: 64px; color: var(--hot); }
      .tile { display: inline-block; max-width: 1300px; margin: 0 0 50px; padding: 26px 50px; background: #fff; border: 6px solid var(--ink);
              border-radius: 28px; box-shadow: 12px 12px 0 var(--ink); }
      .tile .num { margin: 0 0 6px; } .take { margin: 0; font-size: 64px; font-weight: 600; line-height: 1.15; }
      .follow { font: 400 64px "Patrick Hand"; } .follow .big { font-size: 84px; }
      .caption { left: 0; top: 860px; width: ${W}px; text-align: center; font: 400 76px "Patrick Hand"; z-index: 5;
                 text-shadow: ${[3, 6, 10, 16].map((b) => `0 0 ${b}px #fff`).join(", ")}; }
      .handle { left: ${L.left}px; top: 990px; font: 400 58px "Patrick Hand"; }
      .ink { color: var(--ink); } .hot { color: var(--hot); }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${t.total}" data-width="${W}" data-height="${H}">
      ${els.join("\n      ")}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${tl.join("\n      ")}
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
  return { html };
}

// fixed card lengths until the new lines are voiced
const CARD = { intro: 4, bridge: 2.5, outro: 5 };

/** Of a few moments of a video, the one with the most on screen: ink, colour and art, not plain paper (the review's measure). */
export function busiestFrame(video, times) {
  const share = (t) => {
    const px = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=54:96", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 20 });
    let on = 0;
    for (let i = 0; i < px.length; i += 3) { const hi = Math.max(px[i], px[i + 1], px[i + 2]), lo = Math.min(px[i], px[i + 1], px[i + 2]); if (hi - lo > 50 || hi < 110) on++; }
    return on / (px.length / 3);
  };
  return times.map((t) => [t, share(t)]).sort((a, b) => b[1] - a[1])[0][0];
}

/** A reel's one finished video in output/<reel>/ (any of the three names a render or finalize gives it). */
export function finishedVideo(root, reel) {
  const dir = join(root, "output", reel);
  const f = existsSync(dir) && readdirSync(dir).find((n) => new RegExp(`^${reel}-(final_edit|final-edit|FINAL)\\.mp4$`).test(n));
  return f ? join(dir, f) : null;
}

/** Builds hyperframes/<name>/index.html and output/<name>/chapters.txt from the long-form's longform.json.
 *  With --print-text it prints the lines to voice instead (what voice-take.mjs and voice-needed.mjs read). */
export function build(dir, args = []) {
  if (args.includes("--print-text")) { process.stdout.write(spokenText(JSON.parse(readFileSync(join(dir, "longform.json"), "utf8")).lines || {}) + "\n"); return null; }
  const root = join(dir, "..", ".."), name = basename(dir);
  const lf = JSON.parse(readFileSync(join(dir, "longform.json"), "utf8"));
  const read = (...p) => JSON.parse(readFileSync(join(root, ...p), "utf8"));
  const store = join(root, "input", name, "chapters");
  mkdirSync(store, { recursive: true });
  const chapters = lf.chapters.map(({ reel, title }) => {
    const video = finishedVideo(root, reel);
    if (!video) throw new Error(`${reel} has no finished render in output/${reel}/: make and review it first`);
    const copy = join(store, `${reel}.mp4`);
    if (!existsSync(copy) || statSync(copy).size !== statSync(video).size || statSync(copy).mtimeMs < statSync(video).mtimeMs) copyFileSync(video, copy);
    const script = read("hyperframes", reel, "script.json");
    const cuts = chapterCuts({ html: readFileSync(join(root, "hyperframes", reel, "index.html"), "utf8"), script, take: read("input", reel, "voice", "script.words.json") });
    const dur = r3(cuts.reduce((n, [a, b]) => n + b - a, 0));
    const cover = join(store, `${reel}.jpg`);
    if (!existsSync(cover) || statSync(cover).mtimeMs < statSync(copy).mtimeMs) {
      const at = busiestFrame(copy, [0.2, 0.35, 0.5, 0.65].map((f) => f * dur));
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(at), "-i", copy, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "3", cover]);
    }
    return { reel, title: title || script.title || reel, dur, cuts, cards: script.cards, pairs: script.pairs };
  });
  // the take is used only when it says exactly the current lines (make.sh makes a new one when they change)
  const takeFile = join(root, "input", name, "voice", "script.words.json");
  const take = existsSync(takeFile) ? JSON.parse(readFileSync(takeFile, "utf8")) : null;
  const text = spokenText(lf.lines || {});
  const fresh = take && words(take.text).join(" ") === words(text).join(" ");
  if (take && !fresh) console.warn("⚠ the voice says older lines: run make.sh to voice the new ones. Fixed card lengths for now.");
  const said = fresh ? spoken(lf.lines, take) : null;
  const t = timeline({ chapters, intro: said?.intro?.card ?? CARD.intro, bridges: chapters.map((_, i) => said?.bridges?.[i]?.card ?? CARD.bridge), outro: said?.outro?.card ?? CARD.outro });
  const backgrounds = readdirSync(join(root, "input", "general", "background")).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  // "auto": the widest image, since a 16:9 frame stretches a portrait paper texture across 1920 px (bg1 is 563 px wide)
  const width = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width", "-of", "csv=p=0", join(root, "input", "general", "background", f)], { encoding: "utf8" }).trim()) || 0;
  const background = lf.background && lf.background !== "auto" ? lf.background : backgrounds.map((f) => [f, width(f)]).sort((a, b) => b[1] - a[1])[0]?.[0];
  const brandFile = join(root, "input", "general", "brand", "brand.json");
  const { html } = page({ title: lf.title, chapters, t, brand: existsSync(brandFile) ? JSON.parse(readFileSync(brandFile, "utf8")) : null, background, said, creator: lf.lines?.creator });
  writeFileSync(join(dir, "index.html"), html);
  mkdirSync(join(root, "output", name), { recursive: true });
  writeFileSync(join(root, "output", name, "chapters.txt"), t.list);
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  console.log(`✓ index.html  ${mmss(t.total)}  ${chapters.length} chapters  bg: ${background}  ${said ? "(synced to voice)" : "(no voice yet)"}  · chapters.txt in output/${name}/`);
  return { chapters, t };
}

const seconds = (stamp) => stamp.split(":").map(Number).reduce((a, n) => a * 60 + n, 0);

/** The review's long-form rules → [{ level: "ok" | "warn" | "fail", rule, msg }].
 *  list = chapters.txt, total = the video's length, missing = chapters whose reel has no finished render. */
export function checks({ lf, list, total, missing }) {
  const out = [], add = (level, rule, msg) => out.push({ level, rule, msg });
  // YouTube turns the description's list into chapters only when it starts at 0:00, has 3 or more, each 10 s or longer
  const rows = String(list || "").trim().split("\n").filter(Boolean).map((l) => { const [stamp, ...title] = l.split(" "); return { at: seconds(stamp), title: title.join(" ") }; });
  const short = rows.map((r, i) => ({ ...r, len: (rows[i + 1]?.at ?? total) - r.at })).filter((r) => r.len < 10);
  if (rows.length < 3) add("fail", "chapters", `${rows.length} chapters: YouTube shows chapters only with at least 3`);
  else if (rows[0].at !== 0) add("fail", "chapters", "the first chapter must start at 0:00");
  else if (short.length) add("fail", "chapters", short.map((r) => `${r.title} is ${Math.round(r.len)} s`).join(", ") + ": every chapter needs 10 s or more");
  else add("ok", "chapters", `${rows.length} chapters YouTube will show (chapters.txt → the description)`);
  const n = lf.chapters?.length || 0;
  add(n >= 4 && n <= 6 ? "ok" : "warn", "length", `${n} chapters${n >= 4 && n <= 6 ? "" : ": 4 to 6 make the 3 to 8 minutes long-form watch time counts"}`);
  if (missing.length) add("fail", "finished", `no finished render for ${missing.join(", ")}: make and review those reels first`);
  else add("ok", "finished", "every chapter's reel is finished");
  const creator = lf.lines?.creator?.trim();
  if (!creator) add("fail", "perspective", "no line in the creator's own voice (lines.creator): a long-form without one reads as a compilation");
  else if (lf.lines.creatorDraft) add("fail", "perspective", `"${creator}" is a draft: say it in your own words, then remove creatorDraft`);
  else add("ok", "perspective", `the creator's take: "${creator}"`);
  return out;
}
