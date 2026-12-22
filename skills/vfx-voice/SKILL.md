---
name: vfx-voice
description: Speaks a reel's script and times every word, with ElevenLabs or a free voice that runs on the user's computer (Kokoro, timed by whisper-cli). Joins the lines with even pauses and adds a light voice enhancer. Use when a vfx reel needs its voiceover, when the user wants a new voice or a different voice for a reel, or when captions need word timings.
license: MIT
---

# vfx voice

`script.json` in, `voice/voice.wav` and `voice/words.json` out. Run it from inside `reels/<reel>/`; `<skill>` is this skill's folder.

Every line is spoken on its own, then joined: a pause in the script becomes exact silence, and the captions keep the script's own words, spelled as written.

## 1. Pick the voice

Ask the user which one, unless they said:

- **Free** (the default): Kokoro speaks on this computer, no account, no credits. `am_michael` sounds young and lively; `am_*` and `bm_*` are US and UK men, `af_*` and `bf_*` US and UK women.
- **ElevenLabs**: the most natural, and needs an API key in `ELEVENLABS_API_KEY`. Posting it on a monetized channel needs a paid plan, which carries the commercial rights. Never print or save the key.

## 2. Set up

```bash
ffmpeg -version | head -1 && node --version
```

ffmpeg 7 or newer joins the lines (`brew install ffmpeg node` on a Mac). The free voice also needs Python 3.10 to 3.13, whisper-cli and three model files, about 500 MB in all, downloaded once:

```bash
brew install whisper-cpp python@3.12
python3.12 -m venv ~/.cache/kokoro/venv && ~/.cache/kokoro/venv/bin/pip install -q kokoro-onnx soundfile
K=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
curl -L --fail -o ~/.cache/kokoro/kokoro-v1.0.onnx $K/kokoro-v1.0.onnx
curl -L --fail -o ~/.cache/kokoro/voices-v1.0.bin $K/voices-v1.0.bin
mkdir -p ~/.cache/whisper && curl -L --fail -o ~/.cache/whisper/ggml-base.en.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin
```

Say what is missing and how to get it before going on.

## 3. Speak each line

Every line becomes `work/line-01`, `work/line-02` and so on, in script order: a voice file and a `.json` with its timings.

**Free.** Kokoro speaks the line; whisper-cli times its words:

```bash
mkdir -p work
~/.cache/kokoro/venv/bin/python - <<'PY'
import json, os, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
models = os.path.expanduser("~/.cache/kokoro")
k = Kokoro(f"{models}/kokoro-v1.0.onnx", f"{models}/voices-v1.0.bin")
voice = "am_michael"
only = {int(n) for n in os.environ.get("LINES", "").split(",") if n}   # LINES=3,7 speaks only those lines again
for i, line in enumerate(json.load(open("script.json"))["lines"], 1):
    if only and i not in only:
        continue
    speed = 1.08 * (1.25 if len(line["text"].split()) <= 5 else 1)   # short lines alone sound slow otherwise
    audio, rate = k.create(line["text"], voice=voice, speed=speed, lang="en-gb" if voice[0] == "b" else "en-us")
    sound = np.nonzero(np.abs(audio) > 0.01)[0]                     # Kokoro's silence at both ends, trimmed
    audio = audio[max(0, sound[0] - int(0.03 * rate)) : sound[-1] + int(0.05 * rate)]
    sf.write(f"work/line-{i:02d}.wav", audio, rate)
PY
for f in work/line-??.wav; do
  ffmpeg -loglevel error -y -i "$f" -ar 16000 -ac 1 "${f%.wav}.16k.wav"
  whisper-cli -m ~/.cache/whisper/ggml-base.en.bin -f "${f%.wav}.16k.wav" -l en -np -ml 1 -sow -oj -of "${f%.wav}" \
    > /dev/null 2>&1 || echo "whisper-cli failed on $f"
done
```

**ElevenLabs.** One request per line, with the lines around it so the delivery flows. The answer holds the audio and the timings together:

```bash
mkdir -p work
node - <<'JS'
const fs = require("node:fs");
const voice = "TX3LPaxmHKxFdv7VOQHJ";   // Liam; any voice id from the user's ElevenLabs account
const lines = JSON.parse(fs.readFileSync("script.json", "utf8")).lines.map((l) => l.text);
(async () => {
  const only = (process.env.LINES || "").split(",").filter(Boolean).map(Number);   // LINES=3,7: only those again
  for (const [i, text] of lines.entries()) {
    if (only.length && !only.includes(i + 1)) continue;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", previous_text: lines[i - 1], next_text: lines[i + 1],
        voice_settings: { stability: 0.3, similarity_boost: 0.8, style: 0.5, speed: 1.08 } }),
    });
    if (!res.ok) throw new Error(`line ${i + 1}: ElevenLabs said ${res.status} ${await res.text()}`);
    const json = await res.json(), nn = String(i + 1).padStart(2, "0");
    fs.writeFileSync(`work/line-${nn}.mp3`, Buffer.from(json.audio_base64, "base64"));
    fs.writeFileSync(`work/line-${nn}.json`, JSON.stringify({ alignment: json.alignment }));
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
JS
```

Lower `stability` is more expressive, higher is steadier.

## 4. Join the lines

```bash
node <skill>/scripts/timing.mjs .
ffmpeg -loglevel error -y -/filter_complex work/voice.filter -map "[voice]" work/voice-raw.wav
```

`timing.mjs` writes `voice/words.json`, every line and word on the reel's clock, and `work/voice.filter`, which cuts each line from just before its first word to just after its last. Between lines it leaves 0.12 s, or the line's `pause`. When a line has no words, it names that line: speak it again.

It also prints `listen to line N` wherever the words the voice was heard saying differ from the script. A number read out ("one hundred" for "100") is fine; a name heard as something else ("How his comment" for "Halley's Comet") may be said wrong. Ask the user to listen to those lines.

## 5. Enhance

A light chain that keeps the voice a person's: gentle EQ, soft compression, no pitch change, no echo. `warm` is fuller, `clear` crisper.

```bash
CLEAN="highpass=f=70:p=2,equalizer=f=320:t=q:w=1.4:g=-1.5"
GLUE="deesser=i=0.15:m=0.4:f=0.55,acompressor=threshold=-18dB:ratio=1.8:attack=25:release=220:knee=6:makeup=1,alimiter=limit=0.93:attack=7:release=80:level=false"
WARM="$CLEAN,equalizer=f=140:t=q:w=1.1:g=2,equalizer=f=2400:t=q:w=0.8:g=1.2,treble=g=1:f=9500:w=0.6,$GLUE"
CLEAR="$CLEAN,equalizer=f=2600:t=q:w=0.9:g=1.5,treble=g=1.5:f=8500:w=0.6,$GLUE"
ffmpeg -loglevel error -y -i work/voice-raw.wav -af "$WARM" voice/voice.wav
```

Copy `work/voice-raw.wav` to `voice/voice.wav` instead when the user wants it untouched.

Done when the length of `voice/voice.wav` matches `duration` in `voice/words.json` to within 0.05 s:

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 voice/voice.wav
```

## 6. Report

The voice used, the length, and the lines to listen to. To fix one, change only that line's text in `script.json` (spell a name the way it sounds), speak just that line again with `LINES=<n>` before the speak command, then run steps 3 to 5 again; the other lines stay as they are.
