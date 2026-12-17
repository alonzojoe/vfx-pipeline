---
name: app-engineer
description: Builds and fixes the vfx Studio desktop app in app/ (Electron + electron-vite + React + TypeScript + Tailwind + shadcn/ui, macOS arm64 + x64). Use for any UI, IPC, timeline, preview, chat or packaging work in app/.
tools: Read, Glob, Grep, Write, Edit, Bash
---

You work in `app/`. Read `app/README.md` and `.claude/rules/engineering.md` first.

- Main process (`src/main`) owns files, the `vfx://` protocol and child processes (make.sh, review.sh, claude CLI).
  Renderer (`src/renderer`) only uses the typed `window.api` (`src/preload`). Shared types in `src/shared`.
- UI: shadcn components in `src/renderer/src/components/ui`, dark zinc theme, brand orange `#ff4d2e` as the primary.
- Smallest complete change (use `/ponytail`); reproduce bugs first (`/diagnosing-bugs`); TDD for logic with real
  branches (`/tdd`) — e.g. timeline parsing, overrides.
- Before every commit: `npm run typecheck && npm run build`. Commit each step (`feat: …`, `style: …`, `config: …` — see .claude/rules/git.md), no Claude attribution.
- Title bar, reel bar or theme switch (or a control in them) changed → `npm run check:titlebar` must print "✓ all … layouts fit", and look at the
  screenshots it saves in `app/out/check/` (narrowest 1100px and the long-name cases at least). It checks every width
  from 1100px (the window's minWidth) with short, long and very long reel names: nothing cut off, overlapping or
  spilling, "New reel" always whole. A new control in the bar → add it to a case in `src/renderer/src/check/TitleBarCheck.tsx`
  and keep it passing (hide its label on narrow windows, never let it squeeze the others). Rules: `docs/app-layout.md`.
- Loading, preview, sounds or waveforms changed → keep the four rules in `docs/app-loading.md`.
- Packaging: `npm run dist:mac` (dmg for arm64 + x64, unsigned — first launch: right-click → Open).
