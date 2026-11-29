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

# auto-revoice when the words or the voice/model in script.json differ from the ones that made the current file.
# Compare the text the builder actually voices ("auto" CTA resolved) — the raw "auto" never matches, which used to
# re-voice (and spend ElevenLabs credits) on every run.
if [ -f "$VOICE_DIR/script.words.json" ] && ! node -e '
  const s=require(process.argv[1]).voice, w=require(process.argv[2]);
  process.exit(s.id===w.voice && s.model===w.model && (w.text||"").trim()===process.argv[3].trim() ? 0 : 1)' \
  "$HERE/script.json" "$VOICE_DIR/script.words.json" "$(node "$HERE/build.mjs" --print-text)"; then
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
