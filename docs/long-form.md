# Long-form — one 16:9 video from finished reels

Status: built (December 23, 2026). Spec: `docs/specs/0005-long-form.md`.

## Why

Shorts pay far less per view than long videos, and from Feb 1, 2027 YouTube's Partner Program needs 8,000 long-form
watch hours (or 20M Shorts views). A long-form turns 4–6 finished reels into one 3–8 minute video with chapters, so
strong topics earn watch hours without making anything twice.

## How it's built

Each reel's **finished render** becomes a **chapter** (see `GLOSSARY.md`), shown 9:16 in the middle of a 1920×1080
frame with notes beside it:

- **Left:** "Chapter N of M", the reel's title, its two comparisons and a dot per chapter.
- **Right:** the facts from the reel's cards, in the reel's own colours.
- **Cut:** each chapter stops 0.15 s before the reel's call to action (found from its word timings), so the viewer
  hears one call at the end, not one per chapter.

Around the chapters: an **intro** card (the cover on frame 0: the title on an orange band over each reel's busiest
frame), a short **title card** before each chapter, and an **outro** with the creator's take as a tile and the follow
line. The intro, the title cards and the outro are spoken in one new take, with captions on the words.

## Make one

```sh
./scripts/new-longform.sh "Things people mix up" venom-poison-antivenom snow-frost-ice-crystal lava-magma eclipses-moon-phases
```

Every reel must have a finished render in `output/<reel>/`; the script names any that doesn't. It writes
`hyperframes/<name>/longform.json` with drafted lines:

| Key | Says | Notes |
|---|---|---|
| `title` | The video's title | On the cover and every title card |
| `chapters` | `[{reel}, …]` in order | Optional `title` per chapter, else the reel's title |
| `voice` | The first reel's voice settings | Same voice as the reels (ElevenLabs uses credits); `{"engine": "free", "freeVoice": "am_michael"}` for none |
| `lines.intro` | The opening line | |
| `lines.bridges` | One line per chapter's title card | |
| `lines.creator` | **Empty on purpose** | The creator's own take, in their words. The review fails without it |
| `lines.outro` | The closing line | |
| `background` | `"auto"` or a file in `input/general/background/` | `"auto"` = the widest image (16:9 needs width) |

Then fill in `lines.creator` and run:

```sh
hyperframes/<name>/make.sh            # voice (only when the lines changed) → build → render
hyperframes/<name>/make.sh --no-render
hyperframes/<name>/make.sh --revoice  # a new take even if the words are the same
./scripts/review.sh <name>
```

Output (one video, like a reel): `output/<name>/<name>-final_edit.mp4` (or `-final-edit.mp4`) and `chapters.txt`,
the chapter list to paste into the YouTube description.

Log it in `TOPICS.md` like a reel, one row, so the channel's history shows it:

```
| 2026-12-23 | <name> | Long-form: <reel> + <reel> + … | 16:9 long-form, N chapters | "<intro line>" | <voice> | bg: <file> · cta: follow |
```

## In vfx Studio

- **New long-form…** (the ▾ beside New reel): tick 3 or more reels with a finished render (4–6 suggested), put them
  in order, give a title. It runs `new-longform.sh` and opens the long-form.
- A long-form is listed in the reel picker as "long-form", previews at 16:9, and Export and Review run it like a reel.
- Reel-only controls (voice picker, timeline moves, the inspector's lines) are hidden: a long-form is edited in
  `longform.json`, by hand or through the chat.

## Review

`review.sh` sees `longform.json` and checks a long-form by its own rules:

| Check | Rule |
|---|---|
| Size | 1920×1080 |
| Length | 3–8 minutes (warns outside) |
| Frame 0 | ≥ 8 % of the whole frame is content (the cover) |
| Loudness, peaks, dead air | Same as a reel (−14 LUFS, ≤ −1 dBTP, no silence > 0.8 s) |
| Joins | No dead air at a card ↔ chapter cut; every join is listed, to listen to |
| Chapters | YouTube shows chapters only when the list starts at 0:00, has 3 or more, each 10 s or longer |
| Length in chapters | 4–6 chapters (warns outside) |
| Finished | Every chapter's reel still has its finished render |
| Perspective | `lines.creator` is filled in and not marked `creatorDraft` |

## What we learned

- **Dead air at the joins:** padding of 0.4 s before and 0.6 s after each card's line left a 1.1 s silence between
  the intro and the first title card. 0.2 s and 0.3 s leave none.
- **A reel's frame 0 is not its busiest:** the first frames on the cover were nearly empty paper (3 % content). The
  build now picks the busiest of four moments in each chapter for its cover.
- **Mid-reel calls:** four of five reels say "Tap like…" or "Quick follow…" halfway. Chapters cut those lines out
  too (two clips of the reel back to back), so a long-form asks once, at its end.
- **Peaks:** the long-form came out at +0.5 to +2.4 dBTP. Two causes: loudnorm's second pass turns dynamic when its
  gain would break the −1.5 dBTP ceiling, and ffmpeg's own AAC encoder put peaks back on the 4-min file. `render.sh`
  now uses plain gain, a limiter at −2.5 dB and Apple's AAC encoder (−1.9 dBTP), and checks the result.
- **The every-second frame sheet** for a 4-min video was too long a list for ffmpeg: it picks frames with one rule now.
- **Videos with sound in HyperFrames** need `data-has-audio="true"` (or `muted`), or lint refuses them.

## Not yet

- No YouTube upload; `chapters.txt` is pasted by hand.
