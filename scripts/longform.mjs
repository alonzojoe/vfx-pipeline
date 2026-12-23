#!/usr/bin/env node
// Long-forms: one 16:9 video (1920×1080) made from finished reels, each one a chapter (spec 0005, docs/long-form.md).
// A long-form's own build.mjs and make.sh (copied from hyperframes/_longform/) call into this file.

const r3 = (n) => Math.round(n * 1000) / 1000;
const num = (tag, attr) => Number((tag.match(new RegExp(`${attr}="([\\d.]+)"`)) || [])[1]);

/** Where a reel's chapter stops: a moment before the first word of its call to follow or like, on the reel's clock.
 *  The call is the last line, so its words are the take's last words; the reel's voice clips map take time to reel time. */
export function chapterEnd({ html, script, take }) {
  const total = num(html.match(/data-composition-id="main"[^>]*/)[0], "data-duration");
  if (!script.lines.some((l) => l.cta)) return total;
  const said = script.lines.filter((l) => !l.cta).reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0);
  const first = take.words[said];
  if (!first) return total;
  const clips = [...html.matchAll(/<audio id="voice-\d+"[^>]*>/g)].map(([t]) =>
    ({ start: num(t, "data-start"), from: num(t, "data-media-start"), dur: num(t, "data-duration") }));
  const clip = clips.find((c) => first.start >= c.from && first.start < c.from + c.dur);
  return clip ? r3(clip.start + first.start - clip.from - 0.15) : total;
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
