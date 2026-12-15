# vfx Studio title bar layout

The title bar fits every window width the app allows, from **1100px** (the window's `minWidth`) up, whatever the
reel's name. "New reel" is always fully visible.

![The title bar at 1100, 1280, 1440 and 1920px with a long reel name](screenshots/titlebar-widths.png)

## What gives way, in order

| Window width | Title bar |
|---|---|
| any | A long reel name ends in **"…"**. Hovering over the picker shows the full name. The name shrinks first, down to 72px, before anything else moves. |
| < 1280px | Logo without the "vfx Studio" text. **Review** and **Export** become icon buttons, with their names on hover and for VoiceOver. |
| < 1400px | The Script · Voice · Build · Render stages are hidden. |
| < 1600px | Gaps and the stage pills are tighter. |

The controls on the right never shrink: theme, voice, Warm · Clear · Raw, Review, 30/60, Export and New reel.
Only the reel name gives way, and the labels hide at the widths above.

The reel picker is a small grid, `auto | minmax(72px, max-content) | …`. Its own minimum is then the folder icon, 72px of name, the NEW pill and the chevron. It can never be squeezed until its contents spill out. A flex button with `min-w-0` could, and that is how the bug looked: the name, the NEW pill and the trash button piled over the theme switch.

## The checker

```bash
cd app && npm run check:titlebar     # builds, then checks; exit 1 if anything is wrong
```

The checker opens the real title bar (`src/renderer/src/check/TitleBarCheck.tsx`) in a hidden window (`src/main/check.ts`). It runs **4 cases** at **7 widths** (1100, 1180, 1280, 1366, 1440, 1600, 1920).

The 4 cases:
- `short`: money-terms with ElevenLabs.
- `long`: hurricane-typhoon-tornado-cyclone with the free voice "Isabella", the longest voice name.
- `huge`: a 70-character name, the NEW pill, "Exporting…" and Isabella. This is the worst case.
- `none`: no reel.

For each of the 28 layouts it reports:
- the title bar overflowing;
- any control cut off on the right, or sitting under the macOS window buttons;
- any two controls overlapping;
- anything spilling out of its control, or a clipped label (badges such as the orange "no voice" dot may stick out);
- "New reel" missing;
- a long name with no "…", no full-name tooltip, or squeezed below 64px.

It saves a screenshot of every layout to `app/out/check/titlebar-<case>-<width>.png`. Look at the narrowest one and the long-name ones too: the numbers can pass while something still looks off.

On Linux, for example in a cloud session, run it under a virtual display: `xvfb-run -a npx electron --no-sandbox out/main/check.js` after `npm run build`.

**When it runs:**
- `./scripts/ship.sh` runs it whenever a commit touches the title bar or a control in it.
- The app-engineer agent runs it before every title bar commit.

**When the bar changes:**
- Adding a control to the bar → show it in the cases, give it a short or icon-only form for narrow windows, and keep all 28 layouts passing.
- Raising or lowering the window's `minWidth` in `src/main/index.ts` → change `WIDTHS` in `src/main/check.ts` to match.
