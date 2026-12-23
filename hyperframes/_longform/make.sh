#!/usr/bin/env bash
# Makes this long-form: build from longform.json, then render (one 1920×1080 video in output/<name>/).
#   ./make.sh              build + render
#   ./make.sh --no-render  build only
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; P="$(basename "$HERE")"
RENDER=1
for a in "$@"; do case "$a" in --no-render) RENDER=0;; esac; done

echo "▸ Building the long-form from its reels…"
node "$HERE/build.mjs"

if [ "$RENDER" = 1 ]; then
  echo "▸ Rendering…"
  "$ROOT/scripts/render.sh" "$P" hf
fi
