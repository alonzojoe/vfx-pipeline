#!/usr/bin/env bash
# One command: voice (ElevenLabs or the free voice) → sync edit to the voice → render.
#   ./make.sh              # new voice take only when the words, engine or voice changed
#   ./make.sh --revoice    # always a new take (ElevenLabs costs credits)
#   ./make.sh --no-render  # just voice + build (then: ../../scripts/preview.sh <project>)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; P="$(basename "$HERE")"
REVOICE=0; RENDER=1
for a in "$@"; do case "$a" in --revoice) REVOICE=1;; --no-render) RENDER=0;; esac; done

# voice take (scripts/voice-take.mjs): ElevenLabs (default) or the free voice — script.json "voice.engine".
# A new take only when the spoken words, engine or voice changed ("auto" CTA resolved); card, colour, sticker and
# sound changes keep the current take. Old takes are kept in input/<p>/voice/takes/, so switching back is free.
if [ "$REVOICE" = 1 ]; then node "$ROOT/scripts/voice-take.mjs" "$P" --force; else node "$ROOT/scripts/voice-take.mjs" "$P"; fi

# voice enhancer: the channel's own sound (preset in brand.json "voiceFx", or script.json "voice.fx"; "off" = raw).
# Keeps the raw take as script.raw.mp3, so switching presets re-processes it for free (no credits).
node "$ROOT/scripts/voice-fx.mjs" "$P"

echo "▸ Building edit synced to the voice…"
node "$HERE/build.mjs"

if [ "$RENDER" = 1 ]; then
  echo "▸ Rendering…"
  "$ROOT/scripts/render.sh" "$P" hf
fi
