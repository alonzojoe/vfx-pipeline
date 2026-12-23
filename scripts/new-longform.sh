#!/usr/bin/env bash
# Create a long-form: one 16:9 video made from finished reels, one chapter each (docs/long-form.md).
#   ./scripts/new-longform.sh "Nature's mix-ups" venom-poison-antivenom lightning-thunder-static-current snow-frost-ice-crystal
# Every reel needs its finished render in output/<reel>/. Then: hyperframes/<name>/make.sh
source "$(dirname "$0")/_project.sh"
# 3 reels or more: YouTube shows a chapter list only with 3 chapters or more (the review fails below that)
[ $# -ge 4 ] || { echo "usage: new-longform.sh <title> <reel> <reel> <reel> [reel…]   (3 reels or more, in order)"; exit 1; }
TITLE="$1"; shift
NAME="$(slugify "$TITLE")"
[ -n "$NAME" ] && [ "$NAME" != "general" ] || { echo "invalid name"; exit 1; }
D="$ROOT/hyperframes/$NAME"
[ ! -e "$D" ] || { echo "✗ hyperframes/$NAME already exists"; exit 1; }
for r in "$@"; do
  [ -f "$ROOT/hyperframes/$r/script.json" ] || { echo "✗ $r isn't a reel (no hyperframes/$r/script.json)"; exit 1; }
  ls "$ROOT/output/$r" 2>/dev/null | grep -qE "^$r-(final_edit|final-edit|FINAL)\.mp4$" || { echo "✗ $r has no finished render in output/$r/: make and review it first"; exit 1; }
done

mkdir -p "$ROOT/input/$NAME" "$ROOT/output/$NAME" "$D"
for f in meta.json hyperframes.json; do sed "s/__PROJECT__/$NAME/g" "$ROOT/hyperframes/_longform/$f" > "$D/$f"; done
for f in build.mjs make.sh; do cp "$ROOT/hyperframes/_longform/$f" "$D/$f" && chmod +x "$D/$f"; done
ln -s "../../input/$NAME" "$D/assets"      # assets/  -> input/<name> (the chapter videos are copied into chapters/)
ln -s "../../input/general" "$D/general"   # general/ -> input/general
ln -s "../vendor" "$D/vendor"              # local GSAP
# drafted lines from the reels' own cards, in the voice of the first reel (ElevenLabs or free), else the free voice.
# "creator" stays empty: it's the creator's own take, in their words (the review won't pass a long-form without it).
ROOT="$ROOT" TITLE="$TITLE" node -e '
const { readFileSync } = require("node:fs"), { join } = require("node:path");
const reels = process.argv.slice(1), read = (r) => JSON.parse(readFileSync(join(process.env.ROOT, "hyperframes", r, "script.json"), "utf8"));
const scripts = reels.map(read);
// "Lightning and Thunder, then Static and Current Electricity": every comparison the chapter explains
const both = (s) => { const name = (k) => s.cards?.[k]?.label || k; const p = Object.values(s.pairs || {}).map((p) => `${name(p.left)} and ${name(p.right)}`); return p.length ? p.join(", then ") : s.title; };
const v = scripts[0].voice || {};
// every reel has two comparisons, so the intro counts the pairs, not the chapters
const pairs = scripts.reduce((sum, s) => sum + Object.keys(s.pairs || {}).length, 0) || reels.length;
const n = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"][pairs] || String(pairs);
console.log(JSON.stringify({
  title: process.env.TITLE,
  background: "auto",
  // the new lines in the voice of the reels (the first reel settings); a reel with none set gets the free voice
  voice: v.engine ? v : { engine: "free", freeVoice: "am_michael" },
  chapters: reels.map((reel) => ({ reel })),
  lines: {
    intro: `${n} pairs of things people mix up, and how to tell them apart.`,
    bridges: scripts.map((s, i) => `Chapter ${i + 1}: ${both(s)}.`),
    creator: "",
    outro: "That is it for today. Follow for a new one every day.",
  },
}, null, 2));
' "$@" > "$D/longform.json"
echo "✓ hyperframes/$NAME   ($# chapters, edit longform.json)"
echo "Next: write your own take in longform.json \"lines.creator\" (and reword any line), then hyperframes/$NAME/make.sh"
