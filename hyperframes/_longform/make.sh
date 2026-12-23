#!/usr/bin/env bash
# Makes this long-form: voice its new lines, build from longform.json, then render (one 1920×1080 video in output/<name>/).
#   ./make.sh              voice (only when the lines changed) + build + render
#   ./make.sh --revoice    a new take even with the same lines
#   ./make.sh --no-render  voice + build only
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; P="$(basename "$HERE")"
REVOICE=0; RENDER=1
for a in "$@"; do case "$a" in --revoice) REVOICE=1;; --no-render) RENDER=0;; esac; done

# the new lines' voice (scripts/voice-take.mjs), in longform.json "voice" — the free voice by default
if [ "$REVOICE" = 1 ]; then node "$ROOT/scripts/voice-take.mjs" "$P" --force; else node "$ROOT/scripts/voice-take.mjs" "$P"; fi
node "$ROOT/scripts/voice-fx.mjs" "$P"

echo "▸ Building the long-form from its reels…"
node "$HERE/build.mjs"

if [ "$RENDER" = 1 ]; then
  echo "▸ Rendering…"
  "$ROOT/scripts/render.sh" "$P" hf
fi
