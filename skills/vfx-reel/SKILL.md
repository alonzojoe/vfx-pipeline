---
name: vfx-reel
description: Makes a 9:16 explainer reel that compares two pairs of things people mix up (Celsius vs Fahrenheit, venom vs poison). Picks the topic, writes the script with a real example per comparison and the creator's own line, then hands off to voice, scenes, sound and review. Use whenever the user wants an explainer short, a "what's the difference" reel, or gives two things to compare.
license: MIT
---

# vfx reel

A topic in, a finished 1080x1920 reel out, about 30 seconds, on the user's own computer with free tools. This skill writes the script; four more skills make the rest.

Work in the user's current folder. `<reel>` is the reel's name as short lowercase words with dashes, such as `venom-poison-lava-magma`.

- `reels/creator.json` holds the creator's look, shared by every reel.
- `reels/TOPICS.md` logs every reel, one row each. The review reads it to keep reels from repeating.
- `reels/<reel>/script.json` is the script. `voice/`, `assets/`, `index.html` and `out/` come from the next skills, and `work/` is scratch.

Never write over another reel's folder or a row in `TOPICS.md`.

## 1. The creator

Read `reels/creator.json`. When it is missing, ask the user for their handle and an accent colour, then write it:

```json
{
  "handle": [["@knowledgeby", "#161616"], ["joe", "#ff4d2e"]],
  "accent": "#ff4d2e",
  "ink": "#161616",
  "paper": "#ffffff",
  "font": "Patrick Hand",
  "avatar": "avatar/"
}
```

`handle` is the name shown on every frame, in coloured parts. `avatar` is optional: a folder of transparent PNG reactions of the creator, named by feeling (`thinking.png`, `point-left.png`, `laugh.png`). Leave it out when there is none.

## 2. The topic

Two comparisons, each a pair of things people really mix up: venom vs poison, lightning vs thunder, debit vs credit. Both pairs can come from one field or two. Read `reels/TOPICS.md` and pick pairs that aren't in it.

Finance, health and law stay education: explain the terms, never tell the viewer what to buy, take or sign.

## 3. The script

Each comparison follows the same spine; everything around it changes from reel to reel.

1. **"This is X." "This is Y."** One short line each, as its card appears.
2. **The question**: exactly "What's the difference?" or "How are they different?". Use both across a reel.
3. **One line about X, one line about Y**: short, plain, correct.
4. **One real example with numbers**: "Water boils at 100 degrees Celsius. That's 212 Fahrenheit." Check every number twice; it goes on the cards.

After both comparisons:

5. **The creator's line**: their own take, a memory trick or a moment from their life. Ask the user for it. When they ask you to draft one, mark it `"draft": true` and tell them; never invent a personal story for them.
6. **The call**: "follow" or "like", the other one than the previous row in `TOPICS.md`, in new words.

Open with a **hook** that is a different kind than the previous reel's: a question ("Venom or poison?"), a surprising number, "Most people get this wrong", or "This is X. This is Y." The hook is also the big headline on the first frame, so keep it under about 45 letters.

Write the way people talk:

- one idea per line, 5 to 14 words, with contractions and "you";
- numbers in digits and units as they're said: "74 miles an hour", not "74 mph" or "seventy-four miles an hour". The review counts digits to find each comparison's example;
- no "/", "&", "e.g.", brackets or emoji in a spoken line; the card can show the short form;
- pauses only after the question, at the switch between comparisons, and before the call.

Aim for 30 to 40 seconds: about 90 to 110 words. The spine alone takes about 60, so every other word has to earn its place.

## 4. script.json

```json
{
  "topic": "Venom vs Poison + Lava vs Magma",
  "hook": "Snakes aren't *poisonous*!",
  "cards": {
    "venom": { "label": "Venom", "big": "🐍", "sub": "it bites you", "color": "#2f6bff",
               "facts": [["Gets in by", "a bite or sting"], ["Rattlesnake", "≈ 100 mg a bite"]] },
    "poison": { "label": "Poison", "big": "🐸", "sub": "you touch or eat it", "color": "#16a34a",
                "facts": [["Gets in by", "touch or food"]] }
  },
  "pairs": [["venom", "poison"], ["lava", "magma"]],
  "lines": [
    { "text": "Snakes aren't poisonous. They're venomous!", "react": "shocked" },
    { "text": "This is venom.", "pair": 0, "show": "venom" },
    { "text": "This is poison.", "pair": 0, "show": "poison" },
    { "text": "What's the difference?", "pair": 0, "question": true, "pause": 0.3 },
    { "text": "Venom gets in when something bites or stings you.", "pair": 0, "focus": "venom" },
    { "text": "A rattlesnake can push about 100 milligrams in one bite!", "pair": 0, "focus": "venom", "fact": "Rattlesnake" },
    { "text": "My trick? If it bit you, it's venom.", "creator": true },
    { "text": "Follow for one quick comparison a day!", "cta": "follow" }
  ]
}
```

- `hook`: the first-frame headline; `*word*` shows in the accent colour.
- `cards`: one per thing, 1 to 3 checked `facts` each. A fact named in a line's `fact` appears when that line is said; the others are there from the start.
- `lines`: in speaking order. `show` brings a card in, `focus` points the arrow at it, `question` wiggles both cards, `pause` is seconds of silence after the line, `react` picks an avatar reaction, `creator` marks the creator's line, `cta` is `follow` or `like`.

Done when every comparison has a line with a number in it, every number on a card matches the line that says it, and the creator's line is theirs or marked `draft`.

## 5. Log it

Before handing off, add the reel's row to `reels/TOPICS.md`, creating the table when it's new. `vfx-sound` fills in `Sounds`; leave it `-` until then.

```markdown
| Date | Reel | Topic | Hook | Call | Colours | Sounds |
|---|---|---|---|---|---|---|
| 2026-12-21 | venom-poison-lava-magma | Venom vs Poison + Lava vs Magma | myth | follow | blue, green, red, ink | glass |
```

`Hook` is its kind, which the review compares with the previous row:

| Kind | The first line |
|---|---|
| `this-is` | starts "This is …" |
| `myth` | busts a belief: "Snakes aren't poisonous!", "Most people get this wrong" |
| `question` | ends in "?" |
| `number` | leads with a surprising number |
| `statement` | anything else |

`Sounds` is the family `vfx-sound` used.

## 6. Make it

Run the next skills from inside `reels/<reel>/`, in this order:

1. `vfx-voice` speaks the script and times every word.
2. `vfx-scenes` builds the cards, arrow, captions and hook, and renders the video.
3. `vfx-sound` adds sound effects under the voice and sets the loudness.
4. `vfx-review` checks every frame and the originality rules before the user posts it.

When one of these is not installed, say what was left out and that it comes from `npx skills add https://github.com/alonzojoe/vfx-pipeline/tree/main/skills`.

## 7. Change a finished reel

Run only what the change touches, in this order. `scene` is `vfx-scenes`' `scene.mjs`; `place`, `render` and `loud` are `vfx-sound` steps 3 and 4.

| What changed | Run again |
|---|---|
| A line's words | `vfx-voice` for that line, then scene, place, scene, render, loud, review |
| A card, colour, art or `motion.js` | scene, render, loud, review |
| The sounds | place (or edit `sound.json`), scene, render, loud, review |

A voice change moves every moment after it, so the sounds are placed again; the other changes keep the timing.

## 8. Report

The finished file, its length, the two comparisons and their examples, and what the user should check: a number to verify, a drafted creator line to replace.
