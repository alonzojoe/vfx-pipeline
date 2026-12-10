# Learnings: making the free voice sound like a person

The first reel voiced with the free voice (Kokoro + Parakeet) was **hurricane-typhoon-tornado-cyclone** (Dec 8–10,
2026, Liam / `am_liam`). Joe's notes on each render, what was really wrong, how it was measured, and what changed.
Read this before touching `scripts/free-voice.py`, the builder's gap handling or the script-writing rules.

## 1. "The intro is good, but the comparison lines have no emotion and sound slow-mo"

**What was wrong:** Kokoro spoke the script one sentence at a time (and cut at every "…"). A short sentence said on
its own comes out like the end of a speech — slow and flat. The long intro sentence was fine.

**Measured** (words per second, per sentence, from the take's word timings):
| | free voice (before) | free voice (after) | Joe's ElevenLabs reels |
|---|---|---|---|
| short lines ("This is a hurricane.") | 2.73 | 3.70–3.85 | 3.3–4.0 |
| whole reel | 49.3 s | 44.4 s | — |

**Fix (`chunks()`):** speak in beats of up to 200 characters; "…" is a pause, not a cut; a beat ends after the hook
and after an exclamation; real questions and short statements are said alone (packed into a beat they went flat) and
1.25× faster (`SHORT_BOOST`); a quick question ("A cyclone?") runs into its answer.

**Lesson:** a TTS model needs context. Never feed it lone short sentences; never judge a voice by its intro only.
**Check:** words/s per short line ≥ 3.3, pitch movement (semitone spread) not lower than before.

## 2. "Make 'My trick? Same storm, new ocean, new name…' pause at the commas"

**What was wrong:** Kokoro barely stops at a comma (0.01–0.09 s) and gives "…" anything from 0.04 to 0.40 s. No
punctuation trick changes that (tested `...`, `—`, `;`, doubled commas).

**Fix (`add_pauses()`):** after a beat is spoken, stretch the silence after `,` `;` `:` `…` and a mid-line `?` to
`PAUSES` (0.18 / 0.22 / 0.22 / 0.38 / 0.32 s); word timings move with it (captions stay synced: re-heard take, 143/143
words, median 32 ms off).

## 3. "There is a cut at the pauses"

Two causes, both fixed:
1. **The pause was inserted while the voice was still sounding.** Kokoro often runs words together ("storm new" has
   no gap), so the cut landed mid-sound (level 0.05–0.38 right at the cut). → cut on a zero crossing, the word before
   fades out over 35 ms (`FADE_OUT`), the next fades in over 10 ms (`FADE_IN`). Worst level in the 5 ms before a
   pause: 0.133 → 0.014.
2. **The reel builder trimmed mid-line pauses** to `maxWordGap` (0.28 s) by cutting the voice clip — every written
   pause longer than that became a hard cut (the review listed 10 "voice seams"). → the builder keeps any
   punctuation pause (`…` `,` `;` `:` `?` `!`) up to `maxBeatGap` (0.5 s) with the word's trailing-off sound
   (`hyperframes/_template/build.mjs`). Seams to listen to: 10 → 4 (only the script's own line-end `pause`s).

**Lesson:** "silence insertion" is never just zeros — find real silence or fade into it, and make sure no later stage
trims it again. **Check:** `review.sh` seam list + no sample jump > 2× the speech peak at any seam.

## 4. "Put emotion on '!' (higher pitch) and make questions sound like asking"

**What was wrong:** Kokoro says "!" and "?" almost like ".". Worse, it drops a whole octave across "difference?"
(166 → 80 Hz): the question sounded like a statement.

**Fix (`emotion()`, ffmpeg rubberband — same length and timbre, so timings don't move):**
- the last word of a question is steered by its real pitch (`pitch_track()`) to end 2 semitones above where it
  started (`ASK`), at most 4 semitones of correction (`MAX_SHIFT`; 7 at first, lowered on Dec 10);
- a sentence ending in "!" was lifted 1.5 semitones too — **removed the same day, see §7**.

| question word | before (start → end) | after |
|---|---|---|
| "difference?" | 166 → 80 Hz | 185 → 129 Hz |
| "different?" | 117 → 90 Hz | 123 → 127 Hz |
| "cyclone?" | 219 → 131 Hz | 219 → 196 Hz |

Without rubberband in ffmpeg the voice is left as Kokoro made it (no crash). Homebrew's ffmpeg includes it.

## 5. Script writing is half the voice

The free voice reads exactly what is written, so the script carries the emotion (BRAND.md "Punctuation is timing and
emotion" + "Write it the way Joe would say it out loud", the script-writer agent, the vfx Studio chat prompt):
one idea per line (5–14 words), "you" and contractions, spoken openers ("So…", "Here's the thing:", "Wait —"),
numbers and units as said ("74 miles an hour"), commas and one "…" where Joe would breathe, "!" only where he'd really
be excited (~3 per reel), questions that really ask.

## 6. The CTA chips rise

Like and Follow chips now rise in from below the caption band with a small overshoot, then float up and away (the +1
rises too) instead of popping in place — `chips` in `hyperframes/_template/build.mjs`.

## 7. "The intro is robotic, the middle too — the voice is not consistent; the pauses at the end are uneven"

**What was wrong:** the two spots were exactly the "!" lines (the hook "…the same storm!", "…became a typhoon!",
"Quick like if that surprised you!"). Lifting a whole line 1.5 semitones made it sound like a slightly different,
processed person next to every other line. The clarity measure (harmonic-to-noise ratio) did *not* drop (2.7 → 2.8
dB), so the numbers said "fine" while the ear said "robotic": **consistency across lines matters more than any single
line's emotion.** The pauses were uneven because the targets were spread out (comma 0.18, "?" 0.32, "…" 0.38 s) and
Kokoro's own silences were only ever lengthened, never shortened (a 0.43 s "…" next to 0.26 s ones).

**Fix:** no pitch shift for "!" (`EXCITED` = 0 — energy comes from the script and pace); question correction capped
at 4 semitones; pause targets closer together (comma 0.18, `;`/`:` 0.2, "?" 0.28, "…" 0.3 s); a too-long pause has
its quiet middle trimmed (measured in 10 ms frames so a faint breath can't hide it, 40 ms safety margin); one even gap
between lines (0.22 s, 0.28 after a question). Result on the reel: commas 0.18–0.20, "…" 0.27–0.33, mid-line "?"
0.23–0.29 s; the tip line 0.29 / 0.19 / 0.20 / 0.27 s instead of 0.30 / 0.18 / 0.18 / 0.26.

## 8. "Make sure it's clear and good to the eyes" — a blank frame at the topic switch

At 22.5 s one frame had nothing but paper and the handle: the old cards, sticker and caption ended exactly as the new
ones started, and the new sticker began its pop-in at opacity 0. → stickers start visible (squashed and a little low)
and spring up with the same bounce, so the avatar is on screen on every frame (`hyperframes/_template/build.mjs`).
**Check:** grab frames every 1/30 s across each topic switch, not just the 1 s contact sheet.

## 9. "The intro is good now, but the tornado topic is still robotic, with slight pauses that aren't needed"

**What was wrong:** the last processing left on the voice was the question pitch-steering on "different?" and
"cyclone?" — both in the second topic, which is why only that part still sounded robotic. The extra pauses were (a)
Kokoro's own hesitations between words with no punctuation ("A │ cyclone?" 0.13 s, "That's │ our" 0.13 s, "A │
typhoon" 0.14 s), already in the raw voice, and (b) 0.28–0.30 s gaps between "This is a tornado." / "This is a
cyclone." / "How are they different?", so the short lines came out one by one.

**Fix:** no pitch processing at all — every line is Kokoro's own voice (rubberband removed from `free-voice.py`); a
gap ≥ 0.10 s between words with no punctuation is trimmed to `JOIN` 0.05 s; short statements in a row are 0.12 s
apart. Result: no hesitations left, "This is a X." → next 0.20 s instead of 0.30 s, the take 46.1 → 44.4 s; captions
143/143 words heard within a median 40 ms.

**Lessons:** (1) the cleanest voice is the unprocessed one — fix delivery with the script, the pace and the pauses,
not with DSP on the voice; (2) a reviewer's "it's robotic there" points at exactly the lines something was done to —
list what touched those lines first; (3) when a self-check disagrees with itself, suspect the checker: the caption
check cut the audio into 10 s pieces, and every "drifted" word sat on a cut.

## How to check a free-voice reel (do this every time)
1. `./scripts/review.sh <reel>` — loudness −14 LUFS, no dead air, the seam list.
2. Look at `contact.jpg` and `beats.jpg`: one arrow, words and cards in sync, chips in the caption band.
3. Listen to the seams and to every "?" and "!" line — and listen to the whole reel in one go for consistency: one
   line that sounds like a different voice ruins it, even if it measures fine. No gap ≥ 0.10 s between two words
   without punctuation (a hesitation).
4. Frame-step (1/30 s) across every topic switch: never an empty frame.
5. Older free-voice takes keep their old sound until **Regenerate voice** (title-bar voice popover).
