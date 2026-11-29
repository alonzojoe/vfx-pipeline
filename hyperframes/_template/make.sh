#!/usr/bin/env bash
# One command: ElevenLabs voice → sync edit to the voice → render.
#   ./make.sh              # generates the voice only if it doesn't exist yet
#   ./make.sh --revoice    # regenerate the voice (after editing script.json lines or voice settings)
#   ./make.sh --no-render  # just voice + build (then: ../../scripts/preview.sh <project>)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; P="$(basename "$HERE")"
VOICE_DIR="$ROOT/input/$P/voice"
REVOICE=0; RENDER=1
for a in "$@"; do case "$a" in --revoice) REVOICE=1;; --no-render) RENDER=0;; esac; done

# re-voice only when the spoken words or the voice/model changed (scripts/voice-needed.mjs — "auto" CTA resolved);
# card, colour, sticker and sound changes keep the current take and cost no ElevenLabs credits
if [ -f "$VOICE_DIR/script.words.json" ] && node "$ROOT/scripts/voice-needed.mjs" "$P"; then
  echo "▸ Script or voice changed in script.json → regenerating voice"; REVOICE=1
fi
if [ "$REVOICE" = 1 ]; then rm -f "$VOICE_DIR/script.mp3" "$VOICE_DIR/script.raw.mp3" "$VOICE_DIR/script.fx.json" "$VOICE_DIR/script.words.json"; fi
if [ ! -f "$VOICE_DIR/script.mp3" ]; then
  echo "▸ Generating voiceover with ElevenLabs…"
  node "$HERE/build.mjs" --print-text > "$ROOT/input/$P/script.txt"
  # voice settings live in script.json → "voice"
  read -r VID MODEL STAB SIM STYLE SPEED < <(node -e '
    const v=require(process.argv[1]).voice;
    console.log([v.id,v.model,v.stability,v.similarity,v.style,v.speed].join(" "))' "$HERE/script.json")
  "$ROOT/scripts/voice.sh" "$P" -f "$ROOT/input/$P/script.txt" --name script \
    --voice "$VID" --model "$MODEL" --stability "$STAB" --similarity "$SIM" --style "$STYLE" --speed "$SPEED"
fi

# voice enhancer: the channel's own sound (preset in brand.json "voiceFx", or script.json "voice.fx"; "off" = raw).
# Keeps the raw take as script.raw.mp3, so switching presets re-processes it for free (no ElevenLabs credits).
node "$ROOT/scripts/voice-fx.mjs" "$P"

echo "▸ Building edit synced to the voice…"
node "$HERE/build.mjs"

if [ "$RENDER" = 1 ]; then
  echo "▸ Rendering…"
  "$ROOT/scripts/render.sh" "$P" hf
fi
