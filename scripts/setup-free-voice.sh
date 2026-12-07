#!/usr/bin/env bash
# One-time setup for the free voice (docs/free-voice.md): a Python venv with Kokoro (the voice) and sherpa-onnx
# (Parakeet word timings), plus their models (~1 GB) — all in tools/free-voice/, which git ignores. Safe to run again.
#   ./scripts/setup-free-voice.sh          # install / finish an interrupted install
#   ./scripts/setup-free-voice.sh --check  # exit 0 when everything is in place
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/tools/free-voice"; VENV="$DIR/.venv"; M="$DIR/models"
PARAKEET=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
ready() { [ -x "$VENV/bin/python" ] && [ -s "$M/kokoro-v1.0.onnx" ] && [ -s "$M/voices-v1.0.bin" ] && [ -s "$M/$PARAKEET/tokens.txt" ] &&
  "$VENV/bin/python" -c 'import kokoro_onnx, sherpa_onnx, soundfile' 2>/dev/null; }
if [ "${1:-}" = "--check" ]; then ready && echo "✓ free voice installed" && exit 0; echo "✗ free voice not installed"; exit 1; fi
say() { printf '▸ %s\n' "$*"; }

command -v ffmpeg >/dev/null || { echo "ffmpeg is missing. Mac: brew install ffmpeg"; exit 1; }
# kokoro-onnx needs Python 3.10–3.13 (macOS's own python3 is 3.9)
PY=""
for c in python3.13 python3.12 python3.11 python3.10 /opt/homebrew/bin/python3.13 /opt/homebrew/bin/python3.12 \
         /opt/homebrew/bin/python3.11 /usr/local/bin/python3.12 /usr/local/bin/python3.11 python3; do
  p=$(command -v "$c" 2>/dev/null) || continue
  "$p" -c 'import sys; sys.exit(0 if (3, 10) <= sys.version_info[:2] <= (3, 13) else 1)' 2>/dev/null && { PY="$p"; break; }
done
[ -n "$PY" ] || { echo "Python 3.10–3.13 is needed for the free voice. Mac: brew install python@3.12 — then run this again."; exit 1; }

mkdir -p "$M"
if [ ! -x "$VENV/bin/python" ]; then say "creating the Python environment ($("$PY" --version))"; "$PY" -m venv "$VENV"; fi
say "installing Kokoro + sherpa-onnx"
"$VENV/bin/python" -m pip install -q --upgrade pip
"$VENV/bin/python" -m pip install -q --timeout 30 --retries 5 numpy soundfile kokoro-onnx sherpa-onnx

fetch() {  # fetch <file> <url>: writes the file only once the download is complete
  [ -s "$1" ] && return 0
  curl -fL --retry 3 --connect-timeout 20 -o "$1.part" "$2" && mv "$1.part" "$1"
}
say "downloading the voice model (Kokoro, ~350 MB, once)"
K=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
fetch "$M/kokoro-v1.0.onnx" "$K/kokoro-v1.0.onnx"
fetch "$M/voices-v1.0.bin" "$K/voices-v1.0.bin"
if [ ! -s "$M/$PARAKEET/tokens.txt" ]; then
  say "downloading the word-timing model (NVIDIA Parakeet, ~480 MB, once)"
  fetch "$M/$PARAKEET.tar.bz2" "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$PARAKEET.tar.bz2"
  tar -xjf "$M/$PARAKEET.tar.bz2" -C "$M" && rm -f "$M/$PARAKEET.tar.bz2"
fi
ready && echo "✓ free voice installed — choose \"Free voice\" in vfx Studio, or set \"engine\": \"free\" in script.json voice"
