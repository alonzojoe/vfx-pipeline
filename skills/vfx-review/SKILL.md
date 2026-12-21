---
name: vfx-review
description: Reviews a finished vfx reel before it's posted. Checks the export, loudness, dead air and the hook on frame 0, lays out every second and every scene switch to look at, and applies YouTube's rules against repetitive, mass-produced videos by comparing it with the creator's earlier reels. Use before a reel is posted or sent as final, or when the user asks whether a reel is ready, original enough or safe to monetize.
license: MIT
---

# vfx review

`out/<reel>.mp4` in; `out/review/REPORT.md`, `contact.jpg` and `switches.jpg` out. Run it from inside `reels/<reel>/`; `<skill>` is this skill's folder. A reel is posted only after it passes every step below.

## 1. Measure

```bash
node <skill>/scripts/review.mjs .
```

It checks, and writes into `REPORT.md`:

- **Export**: 1080x1920, 30 or 60 fps, H.264 and AAC, 15 to 60 seconds.
- **Sound**: about -14 LUFS, peaks at -1 dBTP or lower, no silence over 0.8 s in the middle.
- **Frame 0**: at least 8% of the top of the first frame is ink or colour. That frame is the cover the feed shows, so it carries the hook.
- **Originality**, against the reels logged in `../TOPICS.md` and the other folders in `reels/`:

  | Rule | Fails when | Warns when |
  |---|---|---|
  | repetitive | a pair was already covered | |
  | template | 30% of the script matches an earlier one | 15% does |
  | storyline | | the hook is the same kind as the previous reel's |
  | educational | a comparison has no real example with a number | |
  | question | | the question isn't "What's the difference?" or "How are they different?" |
  | slideshow | | no card has drawn art |
  | perspective | there's no line in the creator's voice | that line is still a draft |

These follow YouTube's July 2026 wording: it won't pay for "similar or repetitive content", "templated storylines" or AI content "without the creator's original, authentic insights or perspective".

A ✗ means fix it and render again. A ! is worth fixing before posting; tell the user when you leave one.

## 2. Look

Open `contact.jpg`, one frame a second, and `switches.jpg`, frames around every change of comparison. Tick each:

- [ ] Frame 0 shows the hook, the first pair and the handle.
- [ ] Every card, arrow and fact appears as the voice says it.
- [ ] The arrow lands on the card the line is about, and there is only one.
- [ ] No text sits on other text; no caption is cut off or wraps.
- [ ] Nothing important where the apps draw over the video: the top 200 px, below y 1720 (caption and username), or the right 120 px from y 1000 down (like, comment and share). The built layout keeps clear of all three, with the handle as low as it goes at y 1635 to 1719, so anything there was moved by hand.
- [ ] Never an empty frame at a switch: the avatar, a card or a caption is always on screen.
- [ ] Nothing hangs around after its moment; the last frame is a still end pose.

Look closer at any moment you're unsure of:

```bash
npx --yes hyperframes@0.9.26 snapshot . --at <seconds>,<seconds> -o work/snap
```

## 3. Listen

Ask the user to listen once from start to end with headphones, and say what to listen for: one steady voice, no clipped word, sounds under the voice, pauses only on the big beats. You can't hear it; they can.

## 4. Check the facts

Read every number on the cards and in the script once more against a source you trust. Finance, health and law stay explanations, never advice to buy, take or sign something.

## 5. Report

Done when `review.mjs` ends with ✓, every box above is ticked and the facts check out. Tell the user the reel is ready, with its file and the `REPORT.md` path, or list what still has to change.
