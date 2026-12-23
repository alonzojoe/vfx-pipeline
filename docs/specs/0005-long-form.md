# 0005 — Long-form videos from finished reels

Status: ready-for-agent · Branch: `feat/long-form` · Area: `scripts/`, `hyperframes/`, `app/`, docs

## Problem Statement

Joe makes a new 9:16 reel almost every day, but YouTube pays far less per view for Shorts, and from Feb 1, 2027 new
channels need 8,000 hours of long-form watch time to join the Partner Program. `CLAUDE.md` already says to "prefer also
making a long-form (3–8 min) version of strong topics", but nothing in the pipeline makes one: the reel builder is
fixed at 1080×1920, the review rejects any other size, and vfx Studio's preview assumes a 9:16 frame. Making a long-form
video today means editing one by hand in another app.

## Solution

A **long-form** is one 16:9 video (1920×1080) made from 4 to 6 finished reels, each one a **chapter**. Joe picks the
reels and their order; the pipeline does the rest:

- each reel's finished video plays in the middle of the frame, stopped just before its own call to follow or like;
- a panel beside it shows the chapter's title and its facts, and a strip shows where the viewer is in the video;
- between chapters, a title card with a short spoken bridge; an intro that names what's coming; an outro with Joe's
  own take and one call to follow;
- the new lines are spoken in the same voice as the reels (the free voice costs nothing), and voiced again only when
  their words change;
- a `chapters.txt` lists the chapter start times in the form YouTube turns into chapters in the description;
- the review checks it like a reel: size, loudness, dead air at every join, frame 0, the chapter list and originality.

It works from the command line (`./scripts/new-longform.sh`, then `make.sh`) and from vfx Studio, which opens, previews
and exports a long-form like a reel and can start a new one from finished reels.

## User Stories

1. As Joe, I want to turn 4 to 6 of my finished reels into one long-form video, so that my channel earns watch hours, not only Shorts views.
2. As Joe, I want to choose which reels go in and in what order, so that the video tells a story I picked.
3. As Joe, I want each reel to stay exactly as I approved it, so that I don't review the same picture twice.
4. As Joe, I want each chapter to stop before the reel's own "follow for more" line, so that viewers aren't asked to follow every 40 seconds.
5. As Joe, I want one call to follow at the very end, so that the ask comes once, after the value.
6. As a viewer on a TV or laptop, I want the video to fill a 16:9 screen, so that it looks made for long-form and not like a reposted Short.
7. As a viewer, I want to see which chapter I'm in and how many are left, so that I keep watching.
8. As a viewer, I want the chapter's facts beside the reel, so that the side of the screen teaches something too.
9. As a viewer, I want a short intro that says what I'll learn, so that I know why to stay.
10. As a viewer, I want a spoken bridge into each chapter, so that the chapters feel connected.
11. As a viewer, I want captions on every new line, so that I can follow with the sound off.
12. As Joe, I want the new lines in the same voice as my reels, so that the video sounds like one channel.
13. As Joe, I want the new lines voiced with the free voice by default, so that a long-form costs no credits.
14. As Joe, I want the voice made again only when the new lines change, so that rebuilding after a layout change is free.
15. As Joe, I want a chapter list I can paste into the YouTube description, so that YouTube shows chapters in the player.
16. As Joe, I want the chapter list to follow YouTube's rules (first at 0:00, at least 3, each at least 10 seconds), so that the chapters actually appear.
17. As Joe, I want the long-form at −14 LUFS like my reels, so that it isn't louder or quieter than the rest of the channel.
18. As Joe, I want the review to catch dead air at a join, so that the switch between chapters never stalls.
19. As Joe, I want frame 0 to show the video's title, so that the first frame works as a cover.
20. As Joe, I want the review to fail a long-form without a line in my own voice, so that it's never "just a compilation" in YouTube's eyes.
21. As Joe, I want the review to fail a chapter whose reel has no finished render, so that I never publish a half-made chapter.
22. As Joe, I want exactly one video in the long-form's output folder, like every reel, so that I always know which file to upload.
23. As Joe, I want to open a long-form in vfx Studio and see it in a 16:9 preview, so that I can check it where I check my reels.
24. As Joe, I want Export to render a long-form like a reel, so that I don't need the terminal.
25. As Joe, I want "New long-form" in vfx Studio to list my finished reels, so that I can pick them with clicks.
26. As Joe, I want vfx Studio to say which reels can't be picked yet (no render), so that I know what to finish first.
27. As Joe, I want the long-form logged in TOPICS.md, so that I know which reels already went into one.
28. As an agent, I want `docs/long-form.md` to say how a long-form is made and checked, so that I make one the same way every time.
29. As Joe, I want the chapter videos kept out of git, so that the repo doesn't grow by the size of every reel.

## Implementation Decisions

- **Where it lives.** A long-form is a project like a reel: `hyperframes/<name>/` (with `assets/` → `input/<name>`,
  `general/` → `input/general`, `vendor/`), its output in `output/<name>/` under the same one-video rule and file names.
  Its source of truth is `longform.json`; `index.html` is generated.
- **`longform.json`** holds the title, the chapters in order (`{ reel, title }`) and the new lines: one intro, one
  bridge per chapter, one outro, and Joe's line (marked as his, or `draft` until he says it in his words).
- **One shared builder.** `scripts/longform.mjs` holds the logic; each long-form's `build.mjs` and `make.sh` are thin
  copies from `hyperframes/_longform/`, so the app and the scripts treat a long-form like any other project.
- **Chapters are the reels' finished videos**, copied into `input/<name>/chapters/` (ignored by git) and placed as
  9:16 `<video>` clips (`data-has-audio="true"`) in the middle of the 1920×1080 frame. The reels are never rebuilt.
- **Where a chapter stops.** The reel's call starts at its CTA line's first word: the CTA's words are the last words of
  the reel's voice take, and the reel's `<audio id="voice-N">` clips map voice-take time to reel time. The chapter stops
  a moment before that word.
- **Timeline.** intro card → for each chapter: its title card (with its bridge line), then the reel → outro card.
  Card lengths follow their spoken line (a fixed length while there's no voice yet).
- **Chapter list.** Chapter *i* starts at its title card; the first one at 0:00 (the intro belongs to it) and the outro
  belongs to the last, so every chapter is at least a reel long.
- **Voice.** The new lines are voiced through the existing voice tools as one take with word timings, in the engine and
  voice of the long-form's settings (default: the free voice of the first chapter's reel when it used one, otherwise the
  brand's free voice). `voice-needed` decides when a new take is needed.
- **Review.** The review measures a long-form against 1920×1080, frame 0 (the title), loudness, dead air (a join counts),
  the chapter list rules, and originality: Joe's line present and not a draft, and every chapter's reel finished.
- **vfx Studio.** The preview takes the frame size from the composition (`data-width`/`data-height`) instead of assuming
  1080×1920; Export and Review run the long-form's own `make.sh`/`review.sh` like a reel's. "New long-form" in the
  title bar's New menu lists the reels with a finished render, in order, and runs `new-longform.sh`.

## Testing Decisions

- Good tests check what a long-form does from the outside: the times it computes, the page it writes, the rules the
  review applies, the size the app reads. Not how the functions are split.
- Seams:
  1. The long-form plan: where each chapter stops, the timeline and `chapters.txt` (self-check, like `scripts/originality.test.mjs`).
  2. The long-form build: one 1920×1080 composition, unique ids, the chapter clips with sound and the right in/out.
  3. The review's chapter rules (pure function in the same self-check style).
  4. The app's composition parsing reads the frame size (`vitest`, like `app/src/main/services/timeline.test.ts`).
- A render of a real long-form from Joe's reels checks the whole path once (not committed: the reels are his).

## Out of Scope

- Rebuilding reels in a 16:9 layout (the reel builder stays 9:16).
- Background music, new sound effects at joins, or new drawn art in the long-form.
- Uploading, titles, descriptions and thumbnails (`short-video-publish` covers publishing).
- Remotion support.

## Further Notes

- Long-form watch hours are what qualify for YPP; Shorts views count separately (`CLAUDE.md`, YouTube blog Aug 2026).
- Joe's own reels, compiled with new narration and his take, are original, authored content; the review's
  originality rule makes sure the new lines exist.
