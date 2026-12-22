# Spec 0004 — Agent skills: make reels the vfx way, anywhere

Status: ready-for-agent · Branch: `feat/agent-skills` · Area: `skills/` (new), `scripts/`, docs
Tickets: `.scratch/agent-skills/issues/` (01–06)

## Problem Statement

The way this repo makes a reel (two comparisons, a real example each, the creator's own line, word-timed cards and
captions, a hook on frame 0, sounds under the voice, a review before posting) only lives inside this workspace: in
`CLAUDE.md`, `BRAND.md`, `REVIEW.md`, the builder and Joe's agents. An AI agent on another computer, or anyone who likes
the format, can't use it without cloning the whole pipeline and adopting Joe's brand. Clipfora already shares its method
as installable skills; vfx doesn't.

## Solution

A `skills/` folder at the repo root with five public skills, installable with `npx skills add`, MIT licensed, that
teach any coding agent to make a two-comparison explainer reel the vfx way on the user's own computer with free tools.
`vfx-reel` leads and hands off to `vfx-voice`, `vfx-scenes`, `vfx-sound` and `vfx-review`, the same way
`clipfora-clips` hands off. The skills are generic: they ask for the user's handle, colours and optional avatar, and
use Joe's channel as the worked example. Agents working inside this repo keep using the existing agents and commands.

## User Stories

1. As a creator, I want to install the vfx skills with one command, so that my agent can make reels the vfx way.
2. As a creator, I want to give my agent a topic and get back a finished 9:16 reel, so that I don't run every step myself.
3. As a creator, I want my agent to pick two comparisons people really mix up, so that each reel teaches something.
4. As a creator, I want each comparison to follow "This is X. This is Y." → the question → one line each → a real example with numbers, so that my reels share one recognisable format.
5. As a creator, I want the question to be "What's the difference?" or "How are they different?", mixed up, so that the format stays fixed but not robotic.
6. As a creator, I want a real example with checked numbers in every comparison, so that the reel carries knowledge, not just definitions.
7. As a creator, I want the agent to ask me for my own take or memory trick, and never invent a personal story for me, so that every reel carries my real perspective.
8. As a creator, I want a closing call to follow or like that alternates with my previous reel, so that my ask doesn't repeat.
9. As a creator, I want every topic logged and never repeated, so that my channel doesn't look mass-produced.
10. As a creator, I want lines written the way people talk (short, contractions, numbers as said), so that the voice sounds natural.
11. As a creator, I want to choose a paid ElevenLabs voice or a free voice on my own computer, so that I can make reels without credits.
12. As a creator, I want word-level timings for the voice, so that captions and cards land on the spoken word.
13. As a creator, I want pauses only on the big beats and no dead air, so that the reel keeps moving.
14. As a creator, I want a light voice enhancer with no pitch shift, so that the voice sounds like one consistent person.
15. As a creator, I want two cards per comparison with a big symbol, a sub line and 1–3 facts, so that the screen shows the idea.
16. As a creator, I want facts that appear later to show their label and an orange "?" first, so that the cards never sit half blank.
17. As a creator, I want exactly one drawn arrow that points at the card being talked about, so that the eye knows where to look.
18. As a creator, I want my avatar (optional) to react on every line, so that there's a host on screen.
19. As a creator, I want 1–3 word captions in the middle band, synced to the voice, so that the reel works with the sound off.
20. As a creator, I want the hook headline and scene already on frame 0, so that the first frame and the feed cover stop the swipe.
21. As a creator, I want my handle on every frame, so that the reel carries my name wherever it's shared.
22. As a creator, I want nothing important in the platform's UI zones, so that buttons and captions never cover my content.
23. As a creator, I want licensed sound effects under the voice, rotated per reel, so that the mix feels hand-made and is safe from claims.
24. As a creator, I want the finished reel at −14 LUFS and 1080×1920, so that it plays at the right loudness on every platform.
25. As a creator, I want a review that checks specs, loudness, dead air, frame 0 and every scene switch, so that I never post a broken reel.
26. As a creator, I want a contact sheet of the whole reel, so that I can see every frame at a glance.
27. As a creator, I want an originality check against my earlier reels, so that I stay inside YouTube's repetitive-content rules.
28. As a creator, I want my agent to say what it left out when a skill or tool is missing, so that I know what to install.
29. As an agent, I want each skill to state its folder layout and file names, so that skills hand files to each other without guessing.
30. As an agent, I want the word-timing step to be a bundled script with no dependencies, so that I don't rewrite the conversion each time.
31. As Joe, I want the skills checked automatically when they change, so that a broken link or a missing license never ships.
32. As Joe, I want the skills to follow the same layout and license as Clipfora's, so that both repos read the same.
33. As Joe, I want the glossary to say Reel and Topic, so that the skills and the code use one word per idea.

## Implementation Decisions

- **Five skills, one folder each** (`skills/vfx-<name>/`): `SKILL.md` with `name`, `description` (when to use it) and
  `license: MIT`, plus its own `LICENSE`. `skills/LICENSE` and `skills/README.md` (table, install line, two prompts to
  try, "use only content you may use", license covers the skills only). Copyright as in Clipfora.
- **vfx-reel** leads: topic → script (the format above), asks for the creator's line, picks the CTA, logs the topic,
  then hands off in order: voice → scenes → sound → review. Says what was left out when a skill is missing.
- **One working folder per reel** that every skill shares: `reels/<reel>/` with `script.json`, `voice/`, `index.html`,
  `assets/`, `out/`, and `work/` for scratch. `reels/TOPICS.md` is the log the originality check reads.
- **vfx-voice**: every line spoken on its own, by ElevenLabs "with timestamps" (with the lines around it as
  `previous_text`/`next_text`) or for free by Kokoro (`kokoro-onnx`), timed by `whisper-cli -ml 1 -sow -oj`. The bundled
  `timing.mjs` turns either tool's timings into `voice/words.json` (lines and words on the reel's clock, the script's
  own words; shared out by letters when the voice heard other words) and an ffmpeg filter that joins the lines cut at the
  exact sample (`atrim` + `apad=whole_dur`; the concat demuxer drifted 0.1 s on two lines). Needs ffmpeg 7+
  (`-/filter_complex`). The enhancer is the `warm`/`clear` chain from `scripts/voice-fx.mjs`.
- **vfx-scenes** (changed while building): a bundled `scene.mjs` (~250 lines, not the 874-line builder) writes the
  HyperFrames composition from the script, timings and creator: cover on frame 0 (hook + the first pair on paper cards
  + avatar), cards, one arrow per explained line, avatar reactions, 1–3 word captions, tip tile, call chip, handle. Hand-
  writing ~40 timed captions per reel made every agent write such a generator anyway. Per-reel art goes in the card's
  `art` (SVG), extra motion in `motion.js`; `index.html` is always regenerated. HyperFrames reads only files inside the
  reel, so used avatar files are copied into `assets/`. `work/cues.json` lists every moment for the sounds.
- **vfx-sound** (changed while building): the bundled `sound.mjs` makes the kit with ffmpeg's `aevalsrc` (8 cues ×
  3 pitches, families soft/bright/wood/glass), so the sounds are the creator's own and need no license; a creator's own
  licensed folder works too. It maps the cues to sounds (variants rotated, 0–20 ms drift, ±7% level, riser into the call)
  in `sound.json`, which `scene.mjs` adds as `<audio>` clips, and `loud` runs the 2-pass loudnorm to −14 LUFS with peaks under −1 dBTP (aims at −2, then checks the encoded file).
- **vfx-review**: the bundled `review.mjs` checks ffprobe specs, ebur128 loudness, silencedetect dead air, frame-0
  content share (≥ 8%), writes a contact sheet and frames around every switch, and applies the originality rules
  (repeated topic, script overlap, hook kind, real examples, creator's line) against `reels/TOPICS.md` and earlier
  scripts; then a checklist for the eyes and the user's ears.
- **Glossary**: Reel and Topic (`GLOSSARY.md`); the skills use those words.
- **Out of the skills**: Joe's brand (handle, stickers, colours) appears only as the example.

## Testing Decisions

- A good test checks what a user of the skill sees (a skill that installs and links up, a timing file whose words line
  up), never how the script is written inside.
- **Skills check** (main test point): a script that fails when a skill's `name` doesn't match its folder, the
  description or `license: MIT` is missing, its `LICENSE` is missing, a relative link is broken, or the README doesn't
  list it. Self-check test with temporary skill folders. Runs from `ship.sh` whenever `skills/` changes.
- **Word-timing script**: self-check test with an ElevenLabs alignment and a whisper-cli word output, both giving the
  same `[{word, start, end}]`, and a hand-worked three-line timeline.
- **Added while building** (each a new script): self-checks for `scene.mjs` (cover, card and arrow times, captions,
  unique ids), `sound.mjs` (placement rules) and `review.mjs` (originality rules; an empty frame 0 fails on a real video).
- Prior art: `scripts/voice-take.test.mjs`, `scripts/originality.test.mjs` (node assert self-checks), and Clipfora's
  test of its captions script.
- End to end: an agent with only the five skills installed makes one reel from a topic in a temporary folder with the
  free voice, and the reel passes `vfx-review`.

## Out of Scope

- Publishing (title, caption, cover, posting): `short-video-publish` already does it.
- A port of `hyperframes/_template/build.mjs` (the skills bundle a far smaller builder instead).
- Changing the app, the pipeline scripts or the existing agents and commands.
- Long-form versions, Remotion.

## Further Notes

- Follow-up: the claude.ai plugin `vfx-explainer-reel` on Joe's account is out of date (Joe's downloaded SFX); replace
  it with these skills or remove it.
- Install: `npx skills add https://github.com/alonzojoe/vfx-pipeline/tree/main/skills`.
