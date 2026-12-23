# vfx Studio header: title bar + reel bar

The top of the window has two rows. Both fit every window width the app allows, from **1100px** (the window's
`minWidth`) up, whatever the reel's name, so "New reel" and "Export" are always fully visible.

![The title bar and reel bar at 1100, 1440 and 1920px with long reel names](screenshots/titlebar-widths.png)

## The two rows (header B, picked Dec 16, 2026)

The old header had 11 controls in one row, all the same weight, and the theme sat next to the buttons you press every
reel. It is now split by **what each control is about**:

| Row | What's in it | File |
|---|---|---|
| **Title bar** (52px, drags the window) | Logo + "vfx Studio" · reel picker · theme switch · New reel (its ▾ holds New long-form…) | `TitleBar.tsx`, `ThemeSwitch.tsx` |
| **Reel bar** (44px, right under it) | Script · Voice · Build · Render steps · voice engine · Warm/Clear/Raw · 30/60 · Review · Export | `ReelBar.tsx` |

What moved:
- **Theme** (Match macOS / Light / Dark) stays a 3-icon switch, right beside **New reel**. (For a few minutes on
  Dec 16 it lived in a ⋯ menu; Joe wanted it one click away, so it came back.)
- **Delete reel** (the trash button beside the name) → the **reel picker menu**, under Clean up, as
  "Delete <reel>…". It opens the same confirmation with sizes (`docs/cleanup.md`).
- The **steps** are a stepper on the left of the reel bar: ✓ green when done, pulsing orange while running, an empty
  circle when not yet. They always show now, at every width.
- **Voice, Warm/Clear/Raw, 30/60, Review, Export** sit together on the right of the reel bar, with their labels at
  every width.

A long reel name ends in **"…"**, and hovering over the picker shows the full name. The picker is a small grid,
`auto | minmax(72px, max-content) | …`, so it can never be squeezed smaller than what it holds.

The mockup with the options (now, A: one clean row, B: this one) is the "vfx Studio header and performance tracker"
design canvas.

## The checker

```bash
cd app && npm run check:titlebar     # builds, then checks; exit 1 if anything is wrong
```

The checker opens the real title bar and reel bar (`src/renderer/src/check/TitleBarCheck.tsx`) in a hidden window
(`src/main/check.ts`). It runs **4 cases** at **7 widths** (1100, 1180, 1280, 1366, 1440, 1600, 1920): 28 layouts.

The 4 cases:
- `short`: money-terms with ElevenLabs.
- `long`: hurricane-typhoon-tornado-cyclone with the free voice "Isabella", the longest voice name.
- `huge`: a 70-character name, the NEW pill, "Exporting…" and Isabella. This is the worst case.
- `none`: no reel.

For both bars, it reports:
- the bar overflowing;
- any control cut off on the right (and, in the title bar, under the macOS window buttons);
- any two controls overlapping;
- anything spilling out of its control, or a clipped label (badges such as the orange "no voice" dot may stick out).

On top of that:
- **Title bar:** "New reel" missing; a long name with no "…", no full-name tooltip, or squeezed below 64px.
- **Reel bar:** a step (Script, Voice, Build, Render) or Export missing.

It saves a screenshot of every layout (both rows) to `app/out/check/titlebar-<case>-<width>.png`. Look at the
narrowest one and the long-name ones too: the numbers can pass while something still looks off.

On Linux, for example in a cloud session, run it under a virtual display: `xvfb-run -a npx electron --no-sandbox out/main/check.js` after `npm run build`.

**When it runs:**
- `./scripts/ship.sh` runs it whenever a commit touches the title bar, the reel bar, the theme switch or a control in them.
- The app-engineer agent runs it before every header commit.

**When the header changes:**
- Adding a control → put it in the row it belongs to (app-wide → title bar; about the open reel → reel bar), show it in the cases, and keep all 28 layouts passing.
- Raising or lowering the window's `minWidth` in `src/main/index.ts` → change `WIDTHS` in `src/main/check.ts` to match.

## History

- Dec 15, 2026: one-row title bar made responsive (long names end in "…"; labels hid below 1280px) + this checker.
- Dec 16, 2026: split into title bar + reel bar (header B); Delete reel → reel menu; the theme switch stays beside New
  reel.
