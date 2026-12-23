# Video review — run before EVERY publish

Nothing gets published (or sent to Joe as "final") until this passes.

1. Run the automatic part:
   ```bash
   ./scripts/review.sh <project>            # newest render in output/<project>/
   ./scripts/review.sh <project> path/to/video.mp4
   ```
   It writes `output/<project>/review/<video-name>/`:
   - `REPORT.md`: export specs, loudness, peaks, silent gaps, voice-seam list, plus this checklist.
   - `contact.jpg`: a frame every second (labelled with the time).
   - `beats.jpg`: a frame at every line start + 0.6s and at every action (stamp, deposit…).
2. Look at `contact.jpg` and `beats.jpg` frame by frame and tick the checklist below.
3. Listen once start to finish with headphones (seams, SFX levels, stutters).
4. Fix → re-render → re-run `review.sh` until everything passes.
5. Finalize: `./scripts/finalize.sh <project>` — keeps ONLY the approved video as `output/<project>/<project>-final_edit.mp4` (or `-final-edit.mp4`),
   deletes every other render and old review folder in that project's output (one video per project, no confusion),
   and re-runs the review on the final.

## Graphics (look at every frame)
- [ ] **Frame 0 carries the hook** (it is also the feed cover): the hook headline and scene are already on screen, not
      empty paper. REPORT.md's "Hook on screen at frame 0" must be ✅ (≥ 8%). See `docs/hook-first-frame.md`.
- [ ] A card fact that pops in later shows its label with an orange "?" until then, and on the word only the "?" turns
      into the answer. The label never shows twice.
- [ ] **No doubled pointers.** Exactly ONE arrow per pointing beat: the drawn orange arrow. Pointing stickers have
      their black doodle arrows removed (originals in `input/general/my different reactions/_originals-with-doodles/`),
      so never use those originals, and never add a second arrow, hand icon or doodle next to the drawn one.
- [ ] Arrow starts at the fingertip and lands on the card it talks about (not on the caption, not off-card).
- [ ] No border, ring or outline on the cards. Nothing covers a card's label or its text.
- [ ] Stickers have no boxy or straight cut edges and no visible halo/shadow outline.
- [ ] No card is washed out or half-faded at the wrong time (dim is only for the card NOT being talked about).
- [ ] Captions: spelled right, one line, not clipped, not overlapping the cards or the label.
- [ ] Nothing important in the platform UI zones: top 200px, bottom 350px, right 120px (like/comment buttons)
      between y 1000 and 1700.
- [ ] Channel handle `@knowledgeby` (black) + `joe` (orange) is on EVERY frame (incl. the first = thumbnail), same spot
      (y ≈1635–1719, centered under the sticker), plain text in Patrick Hand: no pill/box/avatar, nothing overlapping it.
- [ ] Cards carry no names; only a mock UI of something personal (bank card, account, invoice, pay stub) uses Joe's
      name ("JOE", "Joe's Account"), never "You"/"User"/generic.
- [ ] Each question is exactly "What's the difference?" or "How are they different?" (mixed up is good).
- [ ] Originality section of REPORT.md has no ❌ (YouTube's repetitive / mass-produced rules: new topic, own wording,
      a different hook than the previous reel, a real example per comparison, a line in Joe's OWN words — not a draft).
- [ ] Background fills the frame edge to edge (no strips, borders or letterboxing), and its texture doesn't fight the text.
- [ ] No leftover elements: a stamp, notification, badge, "?" or sparkle hanging around after its beat ends.
- [ ] No text on top of other text (floating numbers, badges, captions over card text).
- [ ] No decorative doodles/ink lines that aren't attached to anything (they read as broken graphics).
- [ ] Every card/state appears when the voice says it (caption word = visual change).

## Motion
- [ ] Entrances aren't jittery or popping at the wrong frame; nothing jumps between two consecutive frames.
- [ ] Card swap between topics is clean (old pair fully gone before the new pair lands).
- [ ] **Frame-step every scene switch** (intro → topic 1, topic 1 → topic 2, topic 2 → Joe's tip) at 1/30 s, ~3
      frames before to ~5 after: never an empty frame (avatar, card or caption always on screen), no flicker.
- [ ] The last frame is a deliberate end pose, not a mid-animation freeze.

## Audio
- [ ] Voice: no stutter, repeated syllable, clipped word or click at the pause seams (REPORT.md lists the seam times).
- [ ] **One consistent voice:** listen to the whole reel in one go — no line that sounds like a different, processed or
      robotic voice (e.g. pitch-shifted), even if it measures fine.
- [ ] **No unneeded pauses:** no gap ≥ 0.10 s between words that have no punctuation (a hesitation); pauses of the same
      kind (comma / "…" / "?") feel the same length; short lines in a row flow.
- [ ] Pauses only on important beats; no dead air longer than ~0.8s (REPORT.md flags silent gaps).
- [ ] SFX are under the voice, never louder than it; no SFX hits mid-word on an important word.
      Check: rebuild the voice-only track from the index.html voice clips and compare 120ms windows at each SFX onset —
      the SFX should add ≤ ~2 dB over the voice there (loud spots that are the voice's own emphasis are fine).
- [ ] Sound doesn't feel machine-made: no identical sample twice in a row for the same cue (variants rotate), Joe's own
      SFX are in the mix as lead hits, library sounds as variants/quiet layers, whoosh on scene changes, riser into CTA.
- [ ] Loudness about −14 LUFS integrated, true peak ≤ −1 dBTP (REPORT.md); nothing distorted.
- [ ] Only licensed sounds (see `input/general/sfx/LICENSES.md`). CC BY credits copied into the description.

## Content / YouTube Partner Program (YPP)
- [ ] New topic and a different format/hook/background from the last video (`TOPICS.md` updated).
- [ ] Education, not advice. Facts double-checked (numbers on the cards add up, e.g. 3,000 − 450 − 120 − 80 = 2,350).
- [ ] Hook in the first 2s, clear payoff, CTA at the end.
- [ ] CTA is follow or like (never save), the other type than the previous reel, its icon pops beside the handle, and
      `TOPICS.md` logs it (`bg: … · cta: <type>`).
- [ ] Mini CTA chips: the closing CTA's chip plays (Follow: avatar + handle, + → ✓; Like: orange button, heart fills),
      any mid-video chip sits at the topic switch, none covers a card or the sticker, captions don't show under it.

## Export
- [ ] 1080×1920, 30 or 60 fps (the app's switch / `FPS=60`), H.264 + AAC, 15–60s (REPORT.md checks these).
- [ ] After `finalize.sh`: `output/<project>/` holds exactly ONE video, `<project>-final_edit.mp4` or
      `<project>-final-edit.mp4` (+ its review folder) — still 1080×1920, ~5 MB per 40s.

## Known past bugs (don't repeat)
| Bug | Cause | Fix |
|---|---|---|
| True peak −0.9 dBTP after render (4-min long-form) | The AAC encode after loudnorm (TP −1.5) adds up to ~0.6 dB of peaks | `render.sh` measures the encoded file and lowers it once with plain gain (a second loudnorm pass turns dynamic and adds peaks) |
| Long-form asked to like/follow inside chapters | Each reel's mid-reel `ctaChip` line came along with its chapter | Chapters cut out ctaChip lines as well as the closing call (`chapterCuts`) |
| Card title touching the card ("Salary": the y tail on the border) | Label row = font line-height, no gap | Label row 96px + 16px gap (`labelH: 112`) |
| Eyes jump from the caption (top) down to the cards and Joe | Caption at y 200 | Caption in the middle, between the cards and Joe (y ≈908); cards from y 200 so titles stay out of the top app UI |
| Doubled arrow (black ↗ + orange) | Sticker art had a doodle arrow | Doodles removed from pointing stickers; only the drawn arrow is allowed |
| Frame 0 empty: paper, a small sticker, the handle (also the cover) | The hook scene and captions popped in from opacity 0 at 0.0 s | Scene drawn at frame 0 + big hook headline; review fails under 8% content (Dec 16) |
| Cards 40% blank white until their facts popped | Unrevealed facts were invisible | Label + orange "?" teaser; only the "?" turns into the answer |
| Fact label shown twice for a few frames as the answer popped | The whole row popped in over its "?" teaser | The label stays; only the value animates |
| Orange border covering "Receipt" label | Focus ring around the card | Rings removed; the arrow alone points |
| Voice stutter at 19–21s | Per-line voice clips padded ±0.1s replayed the next word | One continuous take; cut only at explicit pauses, in the silence midpoint |
| Receipt washed out from frame 0 | GSAP `fromTo` flash rendered its from-state immediately | `immediateRender:false` on overlays |
| Boxy sticker edges | Even-grid crop of the sticker sheets | Re-cut along real gaps + faded cut edges |
| Clipped fingertip | Even-grid crop | Same as above |
| Black ink "burst" lines floating beside the head | Impact-burst effect positioned on the sticker box, not the head | Removed; the elastic pop-in is the reaction effect |
| "+$2,350" text sitting on the "$2,350.00" balance, lingering into the CTA | Floating text over text, long hold | Solid green badge over the transaction list, gone before the next line |
| Dead air ~1s after some lines | ElevenLabs' own sentence pauses (0.6–0.8s) + our pause stacked on top | `pause` = TOTAL silence; other gaps capped (maxLineGap 0.38s / maxWordGap 0.28s) |
| Card logos ("Acme Studio") vanished | New badge reused the CSS class `.brand` already used inside the cards | Unique class names for overlays (`.channel-badge`, `.cb-*`) |
| Reel quieter than other Shorts (−19.5 LUFS) | No loudness pass | `render.sh` normalizes every render to −14 LUFS / −1.5 dBTP |
| Free voice: short lines slow and flat ("no emotion, slow-mo") | Kokoro spoke one sentence at a time | Beats (`chunks()`), short lines alone ×1.25 — docs/learnings-free-voice-reel.md |
| Free voice: a cut at commas / "…" | Pause inserted while the voice still sounded + the builder trimmed mid-line pauses to 0.28 s | Zero-crossing cut + fades (`add_pauses()`); builder keeps punctuation pauses up to `maxBeatGap` 0.5 s |
| Free voice: questions sound like statements | Kokoro drops an octave across the last word | Tried pitch-steering the last word — it sounded robotic, removed; short real questions in the script instead |
| Free voice: hook and "!" lines robotic, "voice not consistent" | Whole "!" lines were pitch-shifted +1.5 semitones | No pitch shift for "!" (`EXCITED` = 0) — energy from the script and pace |
| Free voice: uneven pauses at the end | Pause targets spread out; Kokoro's long silences never shortened | Closer targets + too-long pauses trimmed, one even gap between lines |
| Free voice: robotic in the second topic + small pauses that aren't needed | Question pitch-steering (rubberband) + Kokoro hesitating between words ("A │ cyclone?" 0.13 s) + 0.28 s gaps between "This is a X." lines | No pitch processing at all; no-punctuation gaps trimmed to 0.05 s; short lines in a row 0.12 s apart |
| One blank frame at the topic switch (22.5 s) | Cards, caption and sticker swapped on the same frame; the new sticker started at opacity 0 | Stickers start visible and spring up; frame-step every topic switch |
