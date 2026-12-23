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
