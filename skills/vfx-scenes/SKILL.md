---
name: vfx-scenes
description: Turns a voiced vfx reel into video, with two cards per comparison and their facts, one arrow that points at the card being explained, the creator's avatar reacting, word-timed captions and the hook on the first frame, rendered at 1080x1920 with HyperFrames. Use when a reel has its voice and needs its picture, or when the user wants to change a card, add drawn art or motion, or render again.
license: MIT
---

# vfx scenes

`script.json`, `voice/words.json` and `../creator.json` in; `index.html` out, ready to render. Run it from inside `reels/<reel>/`; `<skill>` is this skill's folder.

## 1. Set up

```bash
node --version && ffmpeg -version | head -1
```

Rendering runs HyperFrames through `npx`, which downloads it and a headless Chrome the first time. It needs the internet every time: the page loads its font from Google Fonts and GSAP from jsDelivr.

## 2. Build

```bash
node <skill>/scripts/scene.mjs .
```

It writes `index.html` from the script and copies the avatar reactions it uses into `assets/`. Run it again after any change; it never needs the voice made again unless the words change.

What it draws, top to bottom, inside the space the apps' buttons leave free:

| Where (y) | What |
|---|---|
| 200 to 872 | The two cards: a label, a big symbol or `art`, a sub line and the facts |
| 908 to 1018 | Captions, 1 to 3 words at a time, on the spoken word |
| 1080 to 1550 | The avatar, one reaction per line |
| 1635 | The handle, on every frame |

- **Frame 0** is the hook headline over the first pair's symbols, with the avatar: it is also the cover the feed shows.
- **Cards** pop in on the line that names them and fly out when the next comparison starts.
- **The arrow** draws from the avatar to the card a `focus` line explains; the other card dims, and the avatar points.
- **Facts** named by a line's `fact` show their label and an orange "?" until that line, then the answer pops in.
- **The question** wiggles both cards under two "?" marks.
- **The creator's line** becomes a tile that stays to the end, and the call adds a Follow or Like chip as the handle pulses.

## 3. Make it the reel's own

Cards with only an emoji read like a slideshow. Give at least one card, in every reel, drawn art: an inline SVG in the card's `art`, 420 by 260, which replaces its symbol. Draw in the creator's ink and accent colours, with thick black outlines, like a sketch.

For movement beyond the built-in pops, write `motion.js` beside the script. Its tweens join the same timeline, `tl`, at absolute times in seconds; give every repeating tween a finite `repeat`, so any frame can be rendered on its own:

```js
tl.to("#card-0-venom .art svg", { rotation: 3, duration: 0.4, yoyo: true, repeat: 7, transformOrigin: "50% 50%" }, 1.2);
```

Elements are named `card-<pair>-<card>`, `arrow-<line>`, `avatar-<line>`, `cap-<n>`, `tip-<line>`, `hook` and `handle`; times come from `voice/words.json`. Change the reel through `script.json`, `motion.js` and `sound.json`, then build again: `index.html` is written over every time.

## 4. Check

```bash
npx --yes hyperframes@0.9.26 lint .
npx --yes hyperframes@0.9.26 snapshot . --at 0,<a time in each comparison>,<the tip>,<the end> -o work/snap
```

Lint must end with `0 error(s)`; its "nested structure" warnings are about the editor's timeline view and don't change the video. Look at every snapshot:

- frame 0 has the hook, the symbols, the avatar and the handle;
- the arrow lands on the card the line is about;
- no text sits on other text, and no caption is cut off.

Done when lint has no errors and every snapshot looks right. Hand the reel to `vfx-sound`: it adds the sound effects and renders the video once, with them.

Render here only when `vfx-sound` isn't installed:

```bash
npx --yes hyperframes@0.9.26 render . -o out/<reel>.mp4 --fps 30 --crf 20
```

## 5. Report

Its length, and which cards carry drawn art or motion.
