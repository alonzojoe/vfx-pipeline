#!/usr/bin/env node
// Reviews a rendered vfx reel before it's posted: export specs, loudness, dead air, the hook on frame 0, a contact
// sheet, frames around every scene switch, and the originality rules against the creator's earlier reels.
//   node review.mjs <reel-folder> [video]     (default: the newest .mp4 in out/)
// Writes out/review/REPORT.md, contact.jpg and switches.jpg; exit 1 when a row fails.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------- originality: YouTube's repetitive-content rules, against the earlier reels ----------
const norm = (t) => String(t || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const words = (t) => norm(t).split(" ").filter(Boolean);
const singular = (w) => w.replace(/ies$/, "y").replace(/([^sui])s$/, "$1");
const term = (t) => words(t).filter((w) => !["a", "an", "the"].includes(w)).map(singular).join(" ");
const pairKey = (a, b) => [term(a), term(b)].sort().join("|");
// scripts write numbers as digits ("76 years"); small number words ("this one", "half") are everyday words, not examples.
// shortcut: "dozens" or "three times" don't count, add them here when a real script needs them
const NUMBER = /\d|\b(hundred|thousand|million|billion|trillion)s?\b/i;
const QUESTIONS = ["what's the difference", "how are they different"];
const SPINE = /^(this is|these are|how are they different|what's the difference)\b/;
const own = (s) => s.lines.filter((l) => !l.cta && !SPINE.test(norm(l.text))).map((l) => norm(l.text));
const shingles = (lines) => { const o = new Set(); for (const l of lines) { const w = l.split(" "); for (let i = 0; i + 3 <= w.length; i++) o.add(w.slice(i, i + 3).join(" ")); } return o; };
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };
const hookKind = (s) => {
  const t = norm(s.lines[0]?.text), raw = String(s.lines[0]?.text || "").trim();
  return /^this is\b/.test(t) ? "this-is" : /most people|everyone|wrong|myth|\b(aren't|isn't|is not|are not)\b/.test(t) ? "myth" : raw.endsWith("?") ? "question" : NUMBER.test(raw) ? "number" : "statement";
};
const pairsOf = (s) => (s.pairs || []).map((p) => (Array.isArray(p) ? p : [p.left, p.right])).map(([a, b]) => [s.cards?.[a]?.label || a, s.cards?.[b]?.label || b]);

/** The originality rules for one reel. `others` = { reel: script } made before it; `rows` = TOPICS.md rows. */
export function originality(name, script, others, rows) {
  const out = [], add = (level, rule, msg) => out.push({ level, rule, msg });
  const earlier = rows.filter((r) => r.reel !== name);
  const prevRow = rows.findIndex((r) => r.reel === name) > 0 ? rows[rows.findIndex((r) => r.reel === name) - 1] : earlier[earlier.length - 1];

  // 1. a new topic: no pair that's in TOPICS.md or in an earlier reel's script
  const mine = pairsOf(script);
  const seen = [];
  for (const r of earlier) for (const part of String(r.topic).split("+")) { const m = part.split(/\bvs\.?\b/i); if (m.length === 2) seen.push({ key: pairKey(m[0], m[1]), what: part.trim(), where: r.reel }); }
  for (const [n, s] of Object.entries(others)) for (const [a, b] of pairsOf(s)) seen.push({ key: pairKey(a, b), what: `${a} vs ${b}`, where: n });
  const dups = mine.map(([a, b]) => seen.find((x) => x.key === pairKey(a, b))).filter(Boolean);
  if (dups.length) for (const d of dups) add("fail", "repetitive", `${d.what} was already covered in ${d.where}: pick a new comparison`);
  else add("ok", "repetitive", `new topic: ${mine.map(([a, b]) => `${a} vs ${b}`).join(" + ")}`);

  // 2. its own words: not a copy of an earlier script around the fixed spine
  const me = shingles(own(script));
  const close = Object.entries(others).map(([n, s]) => ({ n, sim: jaccard(me, shingles(own(s))) })).sort((a, b) => b.sim - a.sim)[0];
  if (close?.sim >= 0.3) add("fail", "template", `${Math.round(close.sim * 100)}% of the script matches ${close.n} word for word: rewrite it`);
  else if (close?.sim >= 0.15) add("warn", "template", `${Math.round(close.sim * 100)}% of the script overlaps ${close.n}: reword the lines that match`);
  else add("ok", "template", `the script is its own${close ? ` (closest: ${close.n}, ${Math.round(close.sim * 100)}%)` : ""}`);

  // 3. a different opener than the previous reel
  const kind = rows.find((r) => r.reel === name)?.hook || hookKind(script);   // the kind the reel logged wins
  if (prevRow?.hook && prevRow.hook === kind) add("warn", "storyline", `the hook is a ${kind}, like ${prevRow.reel}'s: open another way`);
  else add("ok", "storyline", `the hook is a ${kind}${prevRow ? `, ${prevRow.reel} opened with a ${prevRow.hook || "?"}` : ""}`);

  // 4. knowledge, not just names: a real example with a number in every comparison
  mine.forEach(([a, b], p) => {
    const lines = script.lines.filter((l) => l.pair === p && !l.show && !l.question);
    if (!lines.some((l) => NUMBER.test(l.text))) add("fail", "educational", `${a} vs ${b} has no real example with a number`);
  });
  if (!out.some((o) => o.rule === "educational")) add("ok", "educational", "every comparison has a real example with a number");
  const odd = script.lines.filter((l) => l.question && !QUESTIONS.includes(norm(l.text)));
  if (odd.length) add("warn", "question", `${odd.map((l) => `"${l.text}"`).join(", ")}: ask "What's the difference?" or "How are they different?"`);
  else add("ok", "question", "every question is \"What's the difference?\" or \"How are they different?\"");
  const art = Object.values(script.cards || {}).filter((c) => c.art).length;
  if (!art) add("warn", "slideshow", "no card has drawn art: emoji-only cards read like a slideshow");
  else add("ok", "slideshow", `${art} card${art === 1 ? " has" : "s have"} drawn art`);

  // 5. the creator's own perspective
  const mineLine = script.lines.find((l) => l.creator);
  if (!mineLine) add("fail", "perspective", "no line in the creator's own voice: add their take, a memory trick or a moment of theirs");
  else if (mineLine.draft) add("warn", "perspective", `the creator's line is still a draft: "${mineLine.text}"`);
  else add("ok", "perspective", `the creator's line: "${mineLine.text}"`);
  return { results: out, pass: !out.some((o) => o.level === "fail") };
}

/** TOPICS.md rows: | Date | Reel | Topic | Hook | … */
const readRows = (file) => existsSync(file) ? [...readFileSync(file, "utf8").matchAll(/^\|\s*\d{4}-\d\d-\d\d\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/gm)].map((m) => ({ reel: m[1], topic: m[2], hook: m[3] })) : [];

// ---------- the video ----------
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20 });
/** Share of "content" pixels (ink or colour, not paper) in the top 1000 px of a frame, in %. */
function contentShare(video, t) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "crop=1080:1000:0:0,scale=108:100", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 20 });
  const px = r.stdout; let on = 0;
  if (!px || px.length < 108 * 100 * 3) return null;
  for (let i = 0; i < px.length; i += 3) { const hi = Math.max(px[i], px[i + 1], px[i + 2]), lo = Math.min(px[i], px[i + 1], px[i + 2]); if (hi - lo > 50 || hi < 110) on++; }
  return Math.round((on / (px.length / 3)) * 100);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [reel, arg] = process.argv.slice(2);
  if (!reel) { console.error("usage: node review.mjs <reel-folder> [video]"); process.exit(2); }
  const outDir = join(reel, "out");
  const video = arg || (existsSync(outDir) ? readdirSync(outDir).filter((f) => f.endsWith(".mp4")).map((f) => join(outDir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] : null);
  if (!video || !existsSync(video)) { console.error(`no video to review in ${outDir}`); process.exit(2); }
  const rows = [], row = (ok, label, detail) => rows.push({ ok, line: `| ${ok === true ? "✓" : ok === "warn" ? "!" : "✗"} | ${label} | ${detail} |` });

  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", video], { encoding: "utf8" }));
  const v = probe.streams.find((s) => s.codec_type === "video"), a = probe.streams.find((s) => s.codec_type === "audio");
  const dur = Number(probe.format.duration), [fn, fd] = (v?.r_frame_rate || "0/1").split("/").map(Number), fps = fd ? fn / fd : 0;
  row(v?.width === 1080 && v?.height === 1920, "Size 1080x1920", `${v?.width}x${v?.height}`);
  row([30, 60].some((f) => Math.abs(fps - f) < 0.1) || "warn", "30 or 60 fps", fps.toFixed(2));
  row(v?.codec_name === "h264" && a?.codec_name === "aac", "H.264 video, AAC sound", `${v?.codec_name}, ${a?.codec_name || "no sound"}`);
  row(dur >= 15 && dur <= 60 || "warn", "15 to 60 seconds", `${dur.toFixed(1)} s`);
  const lr = sh("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr;
  const I = Number((lr.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/-?[\d.]+/)?.[0]);
  const TP = Number((lr.match(/Peak:\s+(-?[\d.]+) dBFS/g) || []).pop()?.match(/-?[\d.]+/)?.[0]);
  row(Math.abs(I + 14) <= 2 || "warn", "Loudness about -14 LUFS", Number.isFinite(I) ? `${I} LUFS` : "n/a");
  row(TP <= -1 || "warn", "Peaks at -1 dBTP or lower", Number.isFinite(TP) ? `${TP} dBTP` : "n/a");
  const sd = sh("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-vn", "-af", "silencedetect=n=-40dB:d=0.8", "-f", "null", "-"]).stderr;
  const gaps = [...sd.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => [m[1] - m[2], +m[2]]).filter(([s, d]) => s > 0.3 && s + d < dur - 0.3);
  row(!gaps.length || "warn", "No dead air over 0.8 s", gaps.length ? gaps.map(([s, d]) => `${s.toFixed(1)} s (${d.toFixed(1)} s)`).join(", ") : "none");
  const share = contentShare(video, 0);
  row(share >= 8, "Hook on screen at frame 0", `${share}% of the top of the frame (8% or more: the first frame is also the cover)`);

  const rev = join(outDir, "review"); mkdirSync(rev, { recursive: true });
  const cols = 6, n = Math.max(1, Math.ceil(dur)), rowsN = Math.ceil(n / cols);
  const sheet = (file, args) => { const r = sh("ffmpeg", ["-loglevel", "error", "-y", "-i", video, ...args, "-frames:v", "1", join(rev, file)]); if (r.status) row("warn", `Frame sheet ${file}`, `ffmpeg couldn't make it: ${r.stderr.trim().split("\n").pop()}`); };
  sheet("contact.jpg", ["-vf", `fps=1,scale=270:-1,tile=${cols}x${rowsN}:padding=6:color=black`]);
  const cuesFile = join(reel, "work", "cues.json");
  if (existsSync(cuesFile)) {
    const cues = JSON.parse(readFileSync(cuesFile, "utf8"));   // the cover giving way to the cards, each swap, the tip, the call
    const at = [cues.find((c) => c.kind === "card"), ...cues.filter((c) => ["swap", "tip", "cta"].includes(c.kind))].filter(Boolean).flatMap((c) => [-0.1, 0.1, 0.3, 0.5].map((d) => Math.max(0, c.at + d)));
    if (at.length) sheet("switches.jpg", ["-vf", `select='${at.map((t) => `between(t,${t.toFixed(3)},${(t + 0.034).toFixed(3)})`).join("+")}',scale=270:-1,tile=4x${Math.ceil(at.length / 4)}:padding=6:color=black`, "-fps_mode", "vfr"]);
  }

  let orig = null;
  const scriptFile = join(reel, "script.json");
  if (existsSync(scriptFile)) {
    const reels = join(reel, "..");
    const name = basename(realpathSync(reel));
    const topics = readRows(join(reels, "TOPICS.md"));
    const order = topics.map((r) => r.reel);
    const others = {};
    for (const d of readdirSync(reels)) {
      const f = join(reels, d, "script.json");
      if (d === name || !existsSync(f)) continue;
      if (order.includes(name) && order.includes(d) && order.indexOf(d) > order.indexOf(name)) continue;   // only reels made before it
      try { others[d] = JSON.parse(readFileSync(f, "utf8")); } catch { /* a broken script isn't this reel's problem */ }
    }
    orig = originality(name, JSON.parse(readFileSync(scriptFile, "utf8")), others, topics);
    for (const o of orig.results) row(o.level === "ok" ? true : o.level, `Originality: ${o.rule}`, o.msg);
  }

  const fail = rows.some((r) => r.ok === false);
  const report = `# Review: ${basename(video)}\n\n| | Check | Result |\n|---|---|---|\n${rows.map((r) => r.line).join("\n")}\n\n` +
    `Look at contact.jpg (a frame a second) and switches.jpg (the cover giving way, every swap, the tip and the call), then listen once with headphones.\n`;
  writeFileSync(join(rev, "REPORT.md"), report);
  console.log(rows.map((r) => r.line).join("\n"));
  console.log(fail ? `✗ fix the ✗ rows, render again and review again (${join(rev, "REPORT.md")})` : `✓ ready to post once the frames look right (${join(rev, "REPORT.md")})`);
  process.exit(fail ? 1 : 0);
}
