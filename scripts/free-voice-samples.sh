#!/usr/bin/env bash
# Makes the short "hear this voice" samples vfx Studio plays in its voice picker (one per free voice):
#   input/general/voice/free-samples/<voice id>.mp3
# Needs the free voice installed (scripts/setup-free-voice.sh). Re-run after adding a voice to FREE_VOICES: it makes
# only the missing samples (--force remakes them all).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="$ROOT/tools/free-voice/.venv/bin/python"
OUT="$ROOT/input/general/voice/free-samples"
[ -x "$PY" ] || { echo "✗ free voice not installed — run scripts/setup-free-voice.sh"; exit 3; }
mkdir -p "$OUT"
FORCE=0; [ "${1:-}" = "--force" ] && FORCE=1
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# id:name — keep in step with FREE_VOICES in app/src/shared/types.ts
VOICES="am_michael:Michael am_adam:Adam am_echo:Echo am_eric:Eric am_fenrir:Fenrir am_liam:Liam am_onyx:Onyx am_puck:Puck
am_santa:Santa bm_daniel:Daniel bm_fable:Fable bm_george:George bm_lewis:Lewis af_alloy:Alloy af_aoede:Aoede af_bella:Bella
af_heart:Heart af_jessica:Jessica af_kore:Kore af_nicole:Nicole af_nova:Nova af_river:River af_sarah:Sarah af_sky:Sky
bf_alice:Alice bf_emma:Emma bf_isabella:Isabella bf_lily:Lily"
for v in $VOICES; do
  id="${v%%:*}"; name="${v#*:}"
  [ "$FORCE" = 0 ] && [ -s "$OUT/$id.mp3" ] && continue
  printf "Hey, I'm %s. This is a lake. This is a pond. How are they different?\n" "$name" > "$TMP/text.txt"
  "$PY" "$ROOT/scripts/free-voice.py" --text "$TMP/text.txt" --out "$TMP" --voice "$id" --speed 1.08 >/dev/null
  # small mono file: it's only a preview
  ffmpeg -v error -y -i "$TMP/script.mp3" -ac 1 -c:a libmp3lame -b:a 64k -map_metadata -1 "$OUT/$id.mp3"
  echo "✓ $name → input/general/voice/free-samples/$id.mp3"
done
