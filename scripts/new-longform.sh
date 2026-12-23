#!/usr/bin/env bash
# Create a long-form: one 16:9 video made from finished reels, one chapter each (docs/long-form.md).
#   ./scripts/new-longform.sh "Nature's mix-ups" venom-poison-antivenom lightning-thunder-static-current snow-frost-ice-crystal
# Every reel needs its finished render in output/<reel>/. Then: hyperframes/<name>/make.sh
source "$(dirname "$0")/_project.sh"
[ $# -ge 3 ] || { echo "usage: new-longform.sh <title> <reel> <reel> [reel…]   (2 reels or more, in order)"; exit 1; }
TITLE="$1"; shift
NAME="$(slugify "$TITLE")"
[ -n "$NAME" ] && [ "$NAME" != "general" ] || { echo "invalid name"; exit 1; }
D="$ROOT/hyperframes/$NAME"
[ ! -e "$D" ] || { echo "✗ hyperframes/$NAME already exists"; exit 1; }
for r in "$@"; do
  [ -f "$ROOT/hyperframes/$r/script.json" ] || { echo "✗ $r isn't a reel (no hyperframes/$r/script.json)"; exit 1; }
  ls "$ROOT/output/$r/$r"-final{_edit,-edit}.mp4 "$ROOT/output/$r/$r-FINAL.mp4" >/dev/null 2>&1 || { echo "✗ $r has no finished render in output/$r/: make and review it first"; exit 1; }
done

mkdir -p "$ROOT/input/$NAME" "$ROOT/output/$NAME" "$D"
for f in meta.json hyperframes.json; do sed "s/__PROJECT__/$NAME/g" "$ROOT/hyperframes/_longform/$f" > "$D/$f"; done
for f in build.mjs make.sh; do cp "$ROOT/hyperframes/_longform/$f" "$D/$f" && chmod +x "$D/$f"; done
ln -s "../../input/$NAME" "$D/assets"      # assets/  -> input/<name> (the chapter videos are copied into chapters/)
ln -s "../../input/general" "$D/general"   # general/ -> input/general
ln -s "../vendor" "$D/vendor"              # local GSAP
TITLE="$TITLE" node -e '
const reels = process.argv.slice(1);
console.log(JSON.stringify({ title: process.env.TITLE, background: "auto", chapters: reels.map((reel) => ({ reel })) }, null, 2));
' "$@" > "$D/longform.json"
echo "✓ hyperframes/$NAME   ($# chapters, edit longform.json)"
echo "Make it:  hyperframes/$NAME/make.sh"
