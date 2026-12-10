# Free voice — ElevenLabs or a free voice on your Mac

vfx Studio feature. Status: built (December 8, 2026). UI approved from the "Voice switch proposal" canvas.

## Why

Every ElevenLabs take costs about 1 credit per character (~650 per 40 s reel), and a re-voice costs it again. A free
voice that runs on the Mac means drafts, tests and re-takes cost nothing. ElevenLabs stays the default because Liam is
still the most natural voice.

## What we use

| Piece | What it does | License |
|---|---|---|
| [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | The free voice (82M-parameter TTS) | Apache-2.0 — fine for monetized videos |
| [NVIDIA Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) via [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Word timings for captions, cards and actions (speech recognition on the take) | CC-BY-4.0 |

Both run on the Mac, need no account or key, and are downloaded once (~1 GB) into `tools/free-voice/` (not in git).
Idea from [artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills) (MIT).

## Requirements

1. **Choose per reel:** ElevenLabs (Liam) **or** Free voice (Kokoro). **ElevenLabs is the default** for every reel.
2. **When creating a reel:** the new-reel box (where the script is pasted) has a **Voice** switch — ElevenLabs |
   Free voice. Free voice shows all 28 English Kokoro voices to pick, grouped US men (Michael is the default), UK men, US women and
   UK women, in a scrolling list. The picker shows six first (Michael, Adam, Liam, Onyx, Puck, George — plus the picked voice if
   it's another); **More voices · 22** opens all 28 and **Fewer voices** folds them back. (It started with six; all 28
   since December 9, 2026.) The line under it
   says the cost: "about 650 credits per take" or "runs on your Mac · no credits".
3. **For an open reel:** the title bar's voice group gets a button in front of Warm · Clear · Raw showing the reel's
   voice ("ElevenLabs ▾" / "Free · Michael ▾"). It opens a box to switch engine and voice; the box says what the switch
   costs before **Use …** is pressed, then the app makes the new take.
4. **Switching back is free:** every take is kept per engine + voice + words. Going back to a take the reel already had
   restores it — no ElevenLabs credits, no new render of the free voice.
5. **Same files either way:** a free take writes the same `input/<reel>/voice/script.mp3` + `script.words.json`
   (`{text, voice, model, engine, duration, words: [{word, start, end}]}`), spelled as the script, so captions, cards,
   actions, voice-needed, the Warm/Clear/Raw enhancer and the export work unchanged — for old and new reels alike.
6. **No surprise credits:** a reel re-voices only when its words, engine or voice change (`voice-needed.mjs`), and the
   app shows the cost before switching to ElevenLabs.
7. **Install once:** if the free voice isn't installed, choosing it offers **Install free voice (~1 GB, once)**, which
   runs `scripts/setup-free-voice.sh`. It needs Python 3.10–3.13 (`brew install python@3.12` if missing).
8. **Stored in the script:** `script.json` → `"voice": {"engine": "elevenlabs" | "free", "freeVoice": "am_michael", …}`.
   No `engine` = ElevenLabs. The ElevenLabs settings (`id`, `model`, …) stay so switching back works.

## Plan

| Step | Where | What |
|---|---|---|
| 1 | `docs/free-voice.md` | This page |
| 2 | `scripts/setup-free-voice.sh`, `.gitignore` | Venv + kokoro-onnx + sherpa-onnx, models into `tools/free-voice/` |
| 3 | `scripts/free-voice.py` | Kokoro take (sentence by sentence) + Parakeet word timings per sentence, respelled to the script |
| 4 | `scripts/voice-needed.mjs` | `wantedVoice()`: engine + voice + model + words, shared with voice-take |
| 5 | `scripts/voice-take.mjs` (+ test) | Makes the take with the chosen engine; keeps takes in `input/<reel>/voice/takes/` and restores them for free |
| 6 | `hyperframes/_template/make.sh` | Uses voice-take, so `make.sh` follows the engine too |
| 7 | app: types, `services/voiceEngine.ts` (+ test), IPC, preload | Read/set a reel's voice; is the free voice installed; `setup-voice` run |
| 8 | app: `runner.ts` | The voice run = voice-take → voice-fx → build, for every reel |
| 9 | app: `VoiceEngine.tsx` (`VoicePicker`, `VoiceEngineSwitch`) in the title bar | The voice button + switch box |
| 10 | app: `Chat.tsx`, `App.tsx` | Voice switch in the new-reel box; the choice is applied before the first take; checklist names the engine |
| 11 | READMEs, CLAUDE.md, BRAND.md | Document it |

## The chat box (new reel)
With Free voice picked, the chat box shows one line, like the ElevenLabs one: "Michael ▶ · no credits · on your Mac ·
Change voice". ▶ plays the picked voice; **Change voice** opens the title-bar voice popover (six voices, ▶ samples,
More voices), and the line follows what you pick there.

## Regenerate voice
The title-bar voice popover has **Regenerate voice** when the picked voice is the one the reel uses: a fresh take
(`revoice` run = `voice-take.mjs --force` → `voice-fx.mjs` → `build.mjs`), cost shown first — free with the free
voice, about N credits with ElevenLabs. A reel with no voice yet shows an orange dot on the voice button and the
button says **Make voice** (the free voice installs first if it isn't on the Mac). A chat reply on a reel with no
voice also makes it, even when the chat changed nothing — a reel used to stay silent after a failed install.

## How the free voice speaks (pace and lift)
Kokoro used to speak the script one sentence at a time (and cut at every "…"). A short line said on its own comes out
like the end of a speech — slow and flat — so on hurricane-typhoon-tornado-cyclone the intro was lively but "This is a
hurricane." / "This is a tornado." dragged at 2.7 words/s (ElevenLabs reels: 3.3–4.0). `scripts/free-voice.py` now
speaks in beats (`chunks()`):
- sentences are packed into beats of up to 200 characters, and "…" is a pause inside a sentence, not a cut;
- a beat ends after the hook and after an exclamation;
- real questions ("What's the difference?") and short statements ("This is a cyclone.") are said on their own — packed
  into a beat they went flat — and 1.25× faster (`SHORT_BOOST`), because Kokoro drags a short line said alone;
- a quick question ("A cyclone?", "My trick?") runs straight into its answer.

Measured on that reel (Liam, speed 1.08): short lines 2.73 → 3.70 words/s with the same pitch movement, the take
49.3 → 44.4 s, the intro unchanged. Older free takes keep their sound until you press **Regenerate voice**.

## Pauses at commas, "…" and questions
Kokoro barely stops at a comma (0.01–0.09 s) and gives "…" anything from 0.04 to 0.40 s, so a line like "My trick?
Same storm, new ocean, new name… the tornado's the odd one out." ran together with no feeling. After Kokoro speaks a
beat, `add_pauses()` finds the quietest spot right after each `,` `;` `:` `…` and mid-beat `?` and stretches the
silence to `PAUSES` (comma 0.18 s, `;`/`:` 0.22 s, `…` 0.38 s, `?` 0.32 s) — the voice itself is untouched and the
word timings move with it. On the hurricane reel: "trick?" 0.05 → 0.32 s, "storm," / "ocean," 0.04 / 0.01 → 0.17 /
0.19 s, "name…" 0.17 → 0.41 s; re-hearing the finished take, every caption starts within 32 ms (median, worst
165 ms) of its spoken word. Script writers place the breaths: BRAND.md "Punctuation is timing".

## No pitch processing ("!" and "?")
Every line is Kokoro's own voice. On Dec 10 we tried lifting "!" lines (+1.5 semitones) and steering the last word of
a question upward with ffmpeg rubberband; both made those lines sound like a different, robotic voice next to the
others, so both were removed the same day (`docs/learnings-free-voice-reel.md` §4, §7, §9). "!" and "?" get their
energy from the script (short real questions, "!" only on a real surprise) and the pace.
Kokoro also hesitates between words with no punctuation ("A │ cyclone?" 0.13 s, "That's │ our" 0.13 s): those gaps
are trimmed to `JOIN` 0.05 s. Short lines in a row flow with a 0.12 s gap ("This is a tornado. This is a cyclone.").
Pauses fade (`FADE_OUT` 35 ms / `FADE_IN` 10 ms, cut on a zero crossing), a too-long pause has its quiet middle
trimmed (so every pause of a kind is the same length), and the builder keeps punctuation pauses
up to 0.5 s instead of trimming them. The whole story: `docs/learnings-free-voice-reel.md`.

## Speed
Both engines use the reel's `script.json` `"voice": {"speed"}` (1.08 by default), and they land at the same pace: on
celsius-fahrenheit-km-miles the ElevenLabs take is 37.7 s and the free (Adam) take 37.6 s for the same 101 words
(~160 words a minute). The ▶ samples are made at 1.08 and play at the reel's own speed (pitch kept).

## Hearing a voice first
Every free voice tile (new-reel box and title-bar popover) has a ▶ button that plays a ~5 s sample: "Hey, I'm Adam.
This is a lake. This is a pond. How are they different?" One plays at a time, the button turns into ■ while it plays,
and closing the picker stops it. The samples live in `input/general/voice/free-samples/<id>.mp3` (64 kbps mono, ~40 KB
each), so they play before the free voice is installed. `./scripts/free-voice-samples.sh` remakes them — run it after
adding a voice to `FREE_VOICES` (`app/src/shared/types.ts`).

## How it was checked
- `node scripts/voice-needed.test.mjs`, `node scripts/voice-take.test.mjs`, `cd app && npm test` (voiceEngine).
- End to end on a copy of celsius-fahrenheit-km-miles: switching to the free voice (Adam) made a 37.6 s take with all
  101 words timed in 52 s (voice + enhancer + build) on 2 cloud cores; switching back to ElevenLabs brought the original
  take back byte-for-byte without calling ElevenLabs, and the next run said "voice kept".
- The free voice not installed: voice-take stops (exit 3) *before* touching the current take.
