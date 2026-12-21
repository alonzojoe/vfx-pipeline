#!/usr/bin/env node
// Builds a reel's HyperFrames composition from its script, voice timings and the creator's look. No dependencies.
//   node scene.mjs <reel-folder>      (the folder holds script.json and voice/words.json; creator.json is one up)
// Writes index.html, and work/cues.json: when each card, arrow, question, fact, tip and call happens, for the sounds.
// Optional inputs: sound.json [{src, at, dur, volume}] and motion.js (extra GSAP tweens on `tl`); edit those, never
// index.html, because this script writes index.html again every time.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const r3 = (n) => Math.round(n * 1000) / 1000;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// layout, 1080x1920: cards → caption → avatar → handle, one reading band, clear of the apps' buttons
const L = { cardTop: 200, labelH: 112, cardW: 460, cardH: 560, left: 60, right: 560, captionTop: 908, avatarTop: 1080, avatarH: 470, handleTop: 1635 };
const cardBottom = L.cardTop + L.labelH + L.cardH;
const OUTRO = 1;
// avatar reactions to try for each kind of line, first file found wins
const REACT = {
  hook: ["thinking", "confused", "smile"], show: ["smile", "thinking"], question: ["confused", "thinking"],
  left: ["point-left", "point-up-left"], right: ["point-right", "point-up-right"], fact: ["shocked", "laugh", "smile"],
  line: ["smile", "thinking"], creator: ["smile", "cool", "thumbs-up"], cta: ["point-at-you", "smile", "thumbs-up"],
};

/** The composition for one reel. `reel` = { script, words, creator, avatars: [file names], sounds, motion }. */
export function scene({ script, words, creator = {}, avatars = [], sounds = [], motion = "" }) {
  const c = { handle: [["@you", "#161616"]], accent: "#ff4d2e", ink: "#161616", paper: "#ffffff", font: "Patrick Hand", ...creator };
  const lines = script.lines.map((l, i) => ({ ...l, ...words.lines[i], i }));
  if (words.lines.length !== script.lines.length) throw new Error(`script has ${script.lines.length} lines, voice/words.json ${words.lines.length}: speak the voice again`);
  const end = r3(words.duration + OUTRO);
  const next = (l) => lines[l.i + 1]?.start ?? end;
  const pairs = (script.pairs || []).map((p) => (Array.isArray(p) ? p : [p.left, p.right]));
  const firstShow = lines.find((l) => l.pair !== undefined) ?? lines[1] ?? lines[0];
  const html = [], tl = [], cues = [];
  const clip = (id, cls, start, stop, inner, style = "") =>
    html.push(`<div id="${id}" class="clip ${cls}"${style ? ` style="${style}"` : ""} data-start="${r3(start)}" data-duration="${r3(Math.max(0.04, stop - start))}">${inner}</div>`);
  const cue = (at, kind) => cues.push({ at: r3(at), kind });
  const side = (pair, key) => (pairs[pair]?.[0] === key ? "left" : "right");

  // the hook: headline + the first pair's symbols, drawn on frame 0 (it is also the feed cover)
  const hook = String(script.hook ?? lines[0].text);
  if (script.hook !== false) {
    const head = esc(hook).replace(/\*([^*]+)\*/g, `<span style="color:${c.accent}">$1</span>`);
    const [a, b] = pairs[0] || [];
    // each symbol on a small paper card in its card's colour, so the cover reads at a glance
    const sym = (k) => { const card = script.cards?.[k] || {};
      return `<span style="border-top:56px solid ${esc(card.color || c.accent)}">${card.art || esc(card.big ?? "")}</span>`; };
    clip("hook", "hook", 0, firstShow.start, `<h1>${head}</h1>${a ? `<div class="hook-vs">${sym(a)}<b>?</b>${sym(b)}</div>` : ""}`);
    tl.push(`tl.to("#hook .hook-vs b", { y: -18, rotation: 8, duration: 0.5, yoyo: true, repeat: ${Math.max(1, Math.floor(firstShow.start / 0.5))}, ease: "sine.inOut" }, 0);`);
  }

  // cards: in when named, the arrow points at the one being explained, out when the next comparison starts
  pairs.forEach(([a, b], p) => {
    const own = lines.filter((l) => l.pair === p);
    if (!own.length) return;
    const leave = next(own[own.length - 1]);
    for (const key of [a, b]) {
      const card = script.cards?.[key] || { label: key };
      const at = (own.find((l) => l.show === key) ?? own[0]).start;
      const s = side(p, key), id = `card-${p}-${key}`;
      const labels = (card.facts || []).map(([label]) => label);   // a fact belongs to the card that lists it
      const revealed = new Map(own.filter((l) => labels.includes(l.fact) && (!l.focus || l.focus === key)).map((l) => [l.fact, l]));
      const facts = (card.facts || []).map(([label, value], n) => {
        const later = revealed.has(label);
        return `<div class="fact"><span class="fl">${esc(label)}</span><span class="fval"><span id="${id}-v${n}" class="fv"${later ? ' style="opacity:0"' : ""}>${esc(value)}</span>${later ? `<span id="${id}-q${n}" class="fq">?</span>` : ""}</span></div>`;
      }).join("");
      const face = card.art ? `<div class="art">${card.art}</div>` : `<div class="big">${esc(card.big ?? "")}</div>`;
      clip(id, "card-wrap", at, leave, `<div class="label">${esc(card.label ?? key)}</div><div class="card" style="border-top:18px solid ${esc(card.color || c.accent)}">${face}<div class="sub">${esc(card.sub ?? "")}</div>${facts}</div>`, `left:${L[s]}px`);
      tl.push(`tl.from("#${id}", { scale: 0.6, rotation: ${s === "left" ? -8 : 8}, opacity: 0, duration: 0.4, ease: "back.out(1.7)" }, ${r3(at)});`);
      tl.push(`tl.to("#${id}", { x: ${s === "left" ? -700 : 700}, rotation: ${s === "left" ? -12 : 12}, duration: 0.3, ease: "power2.in" }, ${r3(leave - 0.3)});`);
      cue(at, "card");
      (card.facts || []).forEach(([label], n) => {
        const l = revealed.get(label);
        if (!l) return;
        const t = r3(l.start + 0.15);
        tl.push(`tl.to("#${id}-q${n}", { opacity: 0, duration: 0.1 }, ${t});`, `tl.to("#${id}-v${n}", { opacity: 1, duration: 0.1 }, ${t});`,
          `tl.fromTo("#${id}-v${n}", { scale: 1 }, { scale: 1.25, duration: 0.15, yoyo: true, repeat: 1, transformOrigin: "0% 50%", immediateRender: false }, ${t});`);
        cue(t, "fact");
      });
    }
    cue(leave - 0.3, "swap");
    for (const l of own) {
      const ids = [a, b].map((k) => `"#card-${p}-${k}"`);
      if (l.question) {
        tl.push(`tl.to([${ids}], { rotation: 4, duration: 0.09, yoyo: true, repeat: 5, ease: "sine.inOut", immediateRender: false }, ${r3(l.start)});`);
        clip(`ask-${l.i}`, "ask", l.start, next(l), "<b>?</b><b>?</b>");
        tl.push(`tl.from("#ask-${l.i} b", { scale: 0, duration: 0.3, stagger: 0.08, ease: "back.out(2)" }, ${r3(l.start)});`);
        cue(l.start, "question");
      }
      const focus = l.focus && [a, b].includes(l.focus) ? l.focus : null;
      tl.push(`tl.to(${ids[0]}, { opacity: ${focus && focus !== a ? 0.45 : 1}, duration: 0.2 }, ${r3(l.start)});`,
        `tl.to(${ids[1]}, { opacity: ${focus && focus !== b ? 0.45 : 1}, duration: 0.2 }, ${r3(l.start)});`);
      if (focus) {
        // lands near the card's outer side and rises outside the centred captions (≤ 16 letters ≈ x 220–860)
        const s = side(p, focus), tx = s === "left" ? L.left + 110 : L.right + L.cardW - 110, ty = cardBottom + 14,
          sx = s === "left" ? 400 : 680, sy = L.avatarTop + 60;
        const d = `M${sx},${sy} Q${tx},${sy} ${tx},${ty}`;
        const head = `M${tx - 26},${ty + 34} L${tx},${ty} L${tx + 26},${ty + 34}`;
        clip(`arrow-${l.i}`, "arrow", l.start, Math.min(next(l), leave - 0.3), `<svg viewBox="0 0 1080 1920"><path class="shaft" pathLength="1" d="${d}"/><path class="tip" d="${head}"/></svg>`);
        tl.push(`tl.fromTo("#arrow-${l.i} .shaft", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.35, ease: "power2.out" }, ${r3(l.start)});`,
          `tl.from("#arrow-${l.i} .tip", { opacity: 0, duration: 0.05 }, ${r3(l.start + 0.33)});`,
          `tl.fromTo("#card-${p}-${focus}", { scale: 1 }, { scale: 1.05, duration: 0.12, yoyo: true, repeat: 1, immediateRender: false }, ${r3(l.start + 0.35)});`);
        cue(l.start, "arrow"); cue(l.start + 0.35, "land");
      }
    }
  });

  // the creator's line: a big tile that stays to the end; the call: a chip and the handle pulsing
  for (const l of lines) {
    if (l.creator) {
      clip(`tip-${l.i}`, "tip", l.start, end, `<div class="tip-label">${esc(c.tipLabel ?? "My tip")}</div><div class="tip-text">${esc(l.text)}</div>`);
      tl.push(`tl.from("#tip-${l.i}", { y: 80, scale: 0.8, opacity: 0, duration: 0.45, ease: "back.out(1.6)" }, ${r3(l.start)});`);
      cue(l.start, "tip");
    }
    if (l.cta) {
      const like = l.cta === "like";
      clip(`cta-${l.i}`, "cta", l.start, end, `<span>${like ? "♥ Like" : "+ Follow"}</span>`);
      tl.push(`tl.from("#cta-${l.i} span", { scale: 0, duration: 0.35, ease: "back.out(2)" }, ${r3(l.start)});`,
        `tl.fromTo("#handle", { scale: 1 }, { scale: 1.12, duration: 0.18, yoyo: true, repeat: 3, immediateRender: false }, ${r3(l.start + 0.2)});`);
      cue(l.start, "cta");
    }
  }
  cue(words.duration, "end");

  // the avatar reacts on every line
  const used = new Set();
  if (avatars.length) {
    for (const l of lines) {
      const kind = l.i < firstShow.i ? "hook" : l.cta ? "cta" : l.creator ? "creator" : l.question ? "question"
        : l.focus ? side(l.pair, l.focus) : l.fact ? "fact" : l.show ? "show" : "line";   // the arrow starts at the avatar: it points
      const want = [l.react, ...REACT[kind], ...REACT.line].filter(Boolean);
      const file = want.map((n) => avatars.find((f) => f.replace(/\.png$/i, "") === n)).find(Boolean) ?? avatars[0];
      used.add(file);
      const from = l.i === 0 ? 0 : l.start;   // on frame 0 too: it is the feed cover
      html.push(`<img id="avatar-${l.i}" class="clip avatar" src="${c.avatarDir}/${encodeURIComponent(file)}" alt="" data-start="${r3(from)}" data-duration="${r3((lines[l.i + 1]?.start ?? end) - from)}" />`);
      if (l.i) tl.push(`tl.from("#avatar-${l.i}", { scaleY: 0.85, scaleX: 1.08, duration: 0.35, ease: "elastic.out(1, 0.5)", transformOrigin: "50% 100%" }, ${r3(l.start)});`);
    }
  }

  // captions: 1 to 3 words at a time, at most 16 letters, a new one after punctuation
  let n = 0;
  for (const l of lines) {
    const chunks = []; let cur = [];
    l.words.forEach((w, k) => {
      if (cur.length && [...cur, w].map((x) => x.word).join(" ").length > 16) { chunks.push(cur); cur = []; }
      cur.push(w);
      if (cur.length === 3 || /[,.?!;:]$/.test(w.word) || k === l.words.length - 1) { chunks.push(cur); cur = []; }
    });
    chunks.forEach((ch, k) => {
      const stop = k < chunks.length - 1 ? chunks[k + 1][0].start - 0.04 : Math.min(next(l) - 0.04, l.end + 0.3);
      clip(`cap-${++n}`, "caption", ch[0].start, stop, esc(ch.map((w) => w.word).join(" ")));
      tl.push(`tl.from("#cap-${n}", { scale: 0.8, duration: 0.12, ease: "back.out(2)" }, ${r3(ch[0].start)});`);
    });
  }

  const handle = c.handle.map(([t, col]) => `<span style="color:${esc(col)}">${esc(t)}</span>`).join("");
  const audio = [`<audio id="voice" src="voice/voice.wav" data-start="0" data-duration="${words.duration}" data-volume="1"></audio>`,
    ...sounds.map((s, k) => `<audio id="sfx-${k + 1}" src="${esc(s.src)}" data-start="${r3(s.at)}" data-duration="${r3(s.dur)}" data-volume="${s.volume ?? 0.5}"></audio>`)];
  const fonts = [c.font, "Fredoka:wght@600;700"].map((f) => `family=${f.replace(/ /g, "+")}`).join("&");
  const page = `<!doctype html>
<html lang="en" data-resolution="portrait">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1080, height=1920" />
<!-- written by scene.mjs from script.json: change that (or sound.json, motion.js) and run it again -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=block" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1920px; overflow: hidden; background: ${c.paper}; }
#root { position: relative; width: 1080px; height: 1920px; color: ${c.ink}; font-family: "Fredoka", sans-serif;${c.background ? ` background: url("${esc(c.background)}") center / cover;` : ""} }
.clip { position: absolute; }
.hook { left: 60px; top: 220px; width: 960px; text-align: center; z-index: 5; }
.hook h1 { font: 400 118px/1.05 "${c.font}"; }
.hook-vs { display: flex; justify-content: center; align-items: center; gap: 36px; margin-top: 50px; font-size: 190px; line-height: 1; }
.hook-vs span svg { width: 270px; height: 167px; }
.hook-vs span { width: 300px; height: 300px; display: flex; align-items: center; justify-content: center; background: #fff; border: 5px solid ${c.ink}; border-radius: 30px; box-shadow: 10px 10px 0 ${c.ink}; }
.hook-vs b { font: 400 200px "${c.font}"; color: ${c.accent}; }
.card-wrap { top: ${L.cardTop}px; width: ${L.cardW}px; z-index: 4; }
.label { height: ${L.labelH}px; padding-bottom: 16px; display: flex; align-items: flex-end; justify-content: center; font: 400 74px "${c.font}"; }
.card { height: ${L.cardH}px; background: #fff; border: 5px solid ${c.ink}; border-radius: 30px; box-shadow: 10px 10px 0 ${c.ink}; padding: 24px 28px; display: flex; flex-direction: column; align-items: center; gap: 12px; overflow: hidden; }
.big { font-size: 170px; line-height: 1.1; }
.art svg { width: 390px; height: 242px; display: block; }
.sub { font-size: 44px; font-weight: 600; text-align: center; line-height: 1.1; }
.fact { width: 100%; display: flex; justify-content: space-between; gap: 12px; font-size: 34px; border-top: 3px dashed ${c.ink}33; padding-top: 10px; }
.fl { color: #6b7280; font-weight: 600; }
.fval { position: relative; font-weight: 700; text-align: right; }
.fv { display: inline-block; }
.fq { position: absolute; right: 0; top: -8px; font: 400 52px "${c.font}"; color: ${c.accent}; }
.ask { left: 0; top: ${L.cardTop + 40}px; width: 1080px; display: flex; justify-content: space-around; z-index: 6; font: 400 150px "${c.font}"; color: ${c.accent}; }
.arrow { left: 0; top: 0; width: 1080px; height: 1920px; z-index: 3; }
.arrow svg { width: 1080px; height: 1920px; }
.arrow path { fill: none; stroke: ${c.accent}; stroke-width: 12; stroke-linecap: round; stroke-linejoin: round; }
.arrow .shaft { stroke-dasharray: 1; }
.caption { left: 40px; top: ${L.captionTop}px; width: 1000px; height: 110px; display: flex; align-items: center; justify-content: center; z-index: 7; font: 400 84px "${c.font}"; white-space: nowrap; text-shadow: 0 0 18px ${c.paper}, 0 0 8px ${c.paper}; }
.avatar { left: 0; top: ${L.avatarTop}px; width: 1080px; height: ${L.avatarH}px; object-fit: contain; z-index: 2; }
.tip { left: 70px; top: 260px; width: 940px; z-index: 4; background: #fff; border: 5px solid ${c.ink}; border-radius: 30px; box-shadow: 10px 10px 0 ${c.ink}; padding: 40px 50px; text-align: center; }
.tip-label { font: 400 64px "${c.font}"; color: ${c.accent}; }
.tip-text { font-size: 62px; font-weight: 600; line-height: 1.15; margin-top: 20px; }
.cta { left: 0; top: 760px; width: 1080px; display: flex; justify-content: center; z-index: 6; }
.cta span { background: ${c.accent}; color: #fff; font-size: 56px; font-weight: 700; padding: 14px 44px; border-radius: 999px; border: 5px solid ${c.ink}; }
#handle { left: 0; top: ${L.handleTop}px; width: 1080px; height: 84px; text-align: center; z-index: 9; font: 400 70px "${c.font}"; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${end}" data-width="1080" data-height="1920">
${html.join("\n")}
<div id="handle" class="clip" data-start="0" data-duration="${end}">${handle}</div>
${audio.join("\n")}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${tl.join("\n")}
${motion}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
</script>
</body>
</html>
`;
  return { html: page, cues: cues.sort((a, b) => a.at - b.at), duration: end, avatars: [...used] };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const reel = process.argv[2];
  if (!reel) { console.error("usage: node scene.mjs <reel-folder>"); process.exit(2); }
  try {
    const read = (f) => JSON.parse(readFileSync(join(reel, f), "utf8"));
    const creator = existsSync(join(reel, "..", "creator.json")) ? read("../creator.json") : {};
    // HyperFrames only reads files inside the reel's folder, so the avatar and background are copied into assets/
    let avatars = [];
    const dir = creator.avatar && join(reel, "..", creator.avatar);
    if (dir && existsSync(dir)) avatars = readdirSync(dir).filter((f) => /\.png$/i.test(f));
    creator.avatarDir = "assets/avatar";
    if (creator.background) {
      mkdirSync(join(reel, "assets"), { recursive: true });
      copyFileSync(join(reel, "..", creator.background), join(reel, "assets", basename(creator.background)));
      creator.background = `assets/${basename(creator.background)}`;
    }
    const out = scene({
      script: read("script.json"), words: read("voice/words.json"), creator, avatars,
      sounds: existsSync(join(reel, "sound.json")) ? read("sound.json") : [],
      motion: existsSync(join(reel, "motion.js")) ? readFileSync(join(reel, "motion.js"), "utf8") : "",
    });
    if (out.avatars.length) mkdirSync(join(reel, "assets", "avatar"), { recursive: true });
    for (const f of out.avatars) copyFileSync(join(dir, f), join(reel, "assets", "avatar", f));
    writeFileSync(join(reel, "index.html"), out.html);
    mkdirSync(join(reel, "work"), { recursive: true });
    writeFileSync(join(reel, "work", "cues.json"), JSON.stringify(out.cues, null, 1));
    console.log(`index.html: ${out.duration.toFixed(1)} s, ${out.cues.length} cues in work/cues.json`);
  } catch (e) { console.error(`scene: ${e.message}`); process.exit(1); }
}
