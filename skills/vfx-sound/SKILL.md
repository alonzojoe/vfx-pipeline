---
name: vfx-sound
description: Sound-designs a vfx reel, with a pop when a card comes in, a swish and tap for the arrow, a whoosh between comparisons, a riser into the call, all under the voice, a different sound family each reel, then the loudness at -14 LUFS. The sounds are made by code, so they need no license. Use when a vfx reel has its scenes and needs sound effects, or the user wants a different sound or a louder or quieter mix.
license: MIT
---

# vfx sound

`work/cues.json` (from `vfx-scenes`) in; `sound.json`, `assets/sfx/` and the finished `out/<reel>.mp4` out. Run it from inside `reels/<reel>/`; `<skill>` is this skill's folder.

## 1. Pick the family

Read the `Sounds` column of the previous row in `../TOPICS.md` and pick another family, so two reels in a row never sound the same:

| Family | Sounds like |
|---|---|
| `soft` | round, low, calm |
| `bright` | lively, a little toy-like |
| `wood` | dry knocks and clicks |
| `glass` | high, clear, bell-like |

## 2. Make the kit

Once per family, shared by every reel:

```bash
node <skill>/scripts/sound.mjs kit <family> ../sounds/<family>
```

ffmpeg draws every sound from a formula, three pitches each, so the kit is the creator's own and needs no license or credit.

To use bought or downloaded sounds instead, put them in one folder named by the moment they're for (`pop-1.wav`, `pop-2.wav`, `whoosh-1.mp3`; the names are in the table below) and keep their license beside them. Only use sounds whose license allows monetized videos, and copy any credit it asks for into the video's description.

## 3. Place them

```bash
node <skill>/scripts/sound.mjs place . ../sounds/<family>
```

| Moment | Sound |
|---|---|
| A card comes in | `pop` |
| The question | `wobble` |
| The arrow draws, then lands | `swish`, then `tap` |
| A fact appears | `ding` |
| The cards leave; the creator's tile comes in | `whoosh` |
| The call | `riser` ending as it starts, then `chime` |

`sound.json` lists every sound with its time and level. A sound never plays the same sample twice in a row, and each hit drifts up to 20 ms and 7% in level, so the mix doesn't sound machine-made. The levels keep every sound under the voice; lower a `volume` in `sound.json` when one still stands out.

Place them again whenever the voice changes: the cues move with it. Build the scene first, so `work/cues.json` has the new times.

## 4. Render and set the loudness

```bash
node <vfx-scenes>/scripts/scene.mjs .
npx --yes hyperframes@0.9.26 render . -o out/<reel>.mp4 --fps 30 --crf 20
node <skill>/scripts/sound.mjs loud out/<reel>.mp4
```

`<vfx-scenes>` is the `vfx-scenes` skill's folder: building again puts the sounds in `index.html`. `loud` sets the reel to -14 LUFS with its peaks under -1 dBTP, what YouTube, Instagram and TikTok play at, and leaves the picture as it is. Run it once: each run encodes the sound again.

Done when the last command reports the loudness and `out/<reel>.mp4` plays with every sound under the voice. Then write the family into the reel's row in `../TOPICS.md` and hand the reel to `vfx-review`.

## 5. Report

The family used, how many sounds, and the loudness before and after.
