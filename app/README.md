# vfx Studio

The Mac app for the reel pipeline: a CapCut-style editor on top of `hyperframes/<project>`.

| Light | Dark |
|---|---|
| ![vfx Studio in light mode](../docs/screenshots/editor-light.png) | ![vfx Studio in dark mode](../docs/screenshots/editor-dark.png) |

| Panel | What it does |
|---|---|
| **Media bin** (left) | Joe's stickers, the SFX library (search 1,000+ sounds, play to audition), backgrounds and the project's own files. **Drop files from Finder** → copied to `input/<project>/media/`. Drag anything onto the timeline. |
| **Preview** (center) | The real HyperFrames composition, seeked frame-accurately to the playhead, with voice + SFX playing in sync. Safe-zone overlay (REVIEW.md zones). "Rendered" switch plays the FINAL mp4. Full-screen button (right of the controls) fills the screen; <kbd>Esc</kbd> returns. |
| **Timeline** (bottom) | Captions, Cards, Avatar, FX, Media, Voice (waveform), SFX, Background. Click/drag the ruler to scrub, drag clips to move them (snaps to words), drop media to add it, ⌫ removes media you added, zoom slider. |
| **Inspector** (right) | Start/duration of the selected clip, position + volume of added media, and a sticker picker that swaps the reaction for that script line. |
| **Chat** (right) | Claude Code running in the vfx folder (`claude -p`, your own login — no API key). Paste a topic or a script for a new reel (always two comparisons — see BRAND.md §2), ask for changes, "review this reel". It follows CLAUDE.md, BRAND.md, REVIEW.md and `.claude/`. |
| **+ New reel** (title bar, media bin tile, reel picker) | Creates and opens `new-reel` right away (drop files into it), then you paste a topic or a script in the chat: Claude picks the two comparisons, renames the reel, writes the script + cards (builder and voice/sound settings from `hyperframes/_template/`), the app builds the preview and makes the **voice by itself** (ElevenLabs by default, or the **free voice** picked under the chat box — there it's one line, "Michael ▶ · no credits · on your Mac · **Change voice**": ▶ plays the voice and Change voice opens the title-bar voice popover with six voices first and **More voices** for all 28 English voices: US men, UK men, US women, UK women) — no Terminal. Opening any reel that has a script but no voice makes the voice too. The checklist ends with the **originality check** (YouTube's repetitive / mass-produced rules): what would block the export (✗) and what's too close to earlier reels (!). Put your own take in the paste as "My take: …" so the reel carries your real perspective. The new-reel checklist has a **Stop** button while it works (stops the chat and the preview/voice run). |
| **New long-form** (title bar, ▾ beside New reel) | One 16:9 video (1920×1080) made from finished reels, one chapter each (`docs/long-form.md`). The dialog lists every reel, newest first: tick 4 to 6 with a finished render (at least 2; the others say "no finished render yet"), put them in order, give it a title → the app runs `scripts/new-longform.sh` and opens it, then voices its new lines (free voice) and builds it. Write your own take in its `longform.json` `lines.creator` (or ask the chat). A long-form previews at 16:9; Export and Review run like a reel's; it has no voice picker and its timeline is view-only (its builder doesn't read `overrides.json`). |
| **Reel picker** (title bar) | Every reel with its state (draft / no voice / voice ready / FINAL); switch between them. Clean up and **Delete <reel>…** sit at the bottom of its menu. A long name ends in "…" (hover for the full name), so the buttons on the right always fit. |
| **Title bar + reel bar** (top) | Two rows: the title bar holds app-wide things (logo, reel picker, Match macOS / Light / Dark switch, New reel); the **reel bar** under it holds the open reel's steps (Script · Voice · Build · Render), voice, Warm · Clear · Raw, 30/60, Review and Export. Both fit every width from 1100px — checked by `npm run check:titlebar`, see `docs/app-layout.md`. |
| **Export / Review** (reel bar) | Export renders `<p>-final_edit.mp4` or `<p>-final-edit.mp4` (random name, small H.264, same 1080×1920) at the **30 / 60 fps** chosen beside it (saved; `FPS=` for `render.sh`) and then runs `scripts/review.sh <p>`; Review runs the review alone. Export shows a **progress bar** with the stage; every run's log sits behind "Show details" (opens by itself if a run fails). A macOS notification says when a reel is **ready to watch** (voice + preview done) and when an **export is finished** (click → the video in Finder), or if either failed. |
| **Voice** (reel bar) | Warm · Clear · Raw — the voice enhancer preset for every reel (Warm by default), saved in `input/general/brand/brand.json` so the CLI pipeline uses the same one. Picking another re-processes the open reel's kept raw take right away and rebuilds (free, no voice credits). |
| **Voice engine** (reel bar, before Warm · Clear · Raw) | "ElevenLabs ▾" / "Free · Michael ▾": who speaks the open reel. The popover shows what switching costs before you press **Use …**: a new ElevenLabs take (~1 credit per character) or a free take made on the Mac in under a minute; a take the reel already has for the same words comes back for free (`input/<reel>/voice/takes/`). Each free voice has a ▶ button that plays a 5-second sample (`input/general/voice/free-samples/`, made by `scripts/free-voice-samples.sh`) — it works before the free voice is installed. **Regenerate voice** (same popover, when the picked voice is the current one) makes a fresh take of the reel's voice — the popover says the cost first (free, or about N ElevenLabs credits) — and rebuilds to the new timings; a reel with **no voice yet** shows an orange dot on the voice button and the popover offers **Make voice**. The first time, **Install & use** installs the free voice (`scripts/setup-free-voice.sh`, ~700 MB). Saved in the reel's `script.json` `"voice": {"engine", "freeVoice"}` (see `docs/free-voice.md`). |
| **Rebuilds after a chat edit** | The app makes a new voice take only when the spoken words, the engine or the voice changed (`scripts/voice-take.mjs`, which uses `scripts/voice-needed.mjs`). Card, colour, sticker, timing and sound edits just rebuild the preview — no credits. The run log says which: "✓ voice kept … no credits used" or "▸ new voice needed: the spoken words changed". |
| **Usage bars** (timeline toolbar, beside Zoom) | Two icons with a bar each, showing what's **left**: ElevenLabs credits this billing cycle (sound-wave icon) and your Claude plan (orange spark — the 5-hour session or the week, whichever is closer to its limit). Green → amber under 25% → red under 10%; hover for the numbers, reset time and roughly how many reels of voice are left; click to check again. ElevenLabs is read with the key in `.env` from the main process (free — no credits spent; the key never reaches the window). Claude's numbers come from Claude Code's own rate-limit events: every chat updates them, and when the reading is older than 15 min the app asks with one tiny Haiku "ok" (no tools, no project files). The last readings are kept in the app's `usage.json` (userData). Needs a Claude Pro/Max login; the key needs ElevenLabs' "User: Read" access. |
| **Clean up** (reel picker, under your reels) | Deletes every topic's whole folder in `output/` (each video + its review frames) to free space; scripts, cards and voices stay, so any reel can be exported again. A validation lists every topic folder with its size and the total first — nothing is deleted until you press **Delete · size**, and it can't be undone (no Trash). Afterwards the list shows the cleaned topics without their FINAL dot; the picker re-reads every reel's state each time it opens. |
| **Delete reel** (reel picker menu, "Delete <reel>…") | Deletes the open reel completely: `hyperframes/<reel>` (script, cards), `input/<reel>` (voice, media), `output/<reel>` (video) and its Remotion edit. Same validation with sizes first; the app then opens the next reel. Both are disabled while a run is going. Details: `docs/cleanup.md`. |

**Appearance:** the Match macOS / Light / Dark switch beside New reel in the title bar. Saved in the app's `settings.json` (userData,
next to the vfx-folder choice), applied with Electron's `nativeTheme` before the window opens and tagged on `<html>`
by the preload before the first paint — no flash on launch. System follows macOS live.

**App icon:** <img src="../docs/screenshots/icons.png" alt="vfx Studio icon, default and dark style" width="256" align="right">
on macOS 26 Tahoe+ it follows **System Settings → Appearance → Icon & widget style** (Default, Dark, Clear, Tinted) —
switching Light/Dark mode alone doesn't change it, same as Apple's apps. It's an Icon Composer icon
(`build/AppIcon.icon`) that `npm run icon` compiles into `Assets.car` during `npm run dist:mac`; this needs
**Xcode 26** (`actool`). Without it, and on macOS 11–15, the app has the classic orange icon (`build/icon.png`).
In `npm run dev` the Dock shows that classic icon too. Dev runs inside Electron's own app bundle, which the `predev` step
renames to `vfx Studio.app` (`scripts/dev-app-name.ts`) and gives our icon, so the menu bar, Dock, ⌘-Tab and
notifications say **vfx Studio** with its own icon.

Keys: <kbd>Space</kbd> play/pause · <kbd>Home</kbd>/<kbd>End</kbd> start/end · <kbd>←</kbd>/<kbd>→</kbd> one frame · <kbd>⇧</kbd>+arrow one second · <kbd>Esc</kbd> leave full screen.

## How edits are saved

`script.json` stays the source of truth. Timeline edits go to `hyperframes/<project>/overrides.json`
(`moves` = seconds to shift a generated element, `added` = media you dropped). Every `build.mjs` applies it through
`scripts/overrides.mjs` and the app rebuilds automatically after each edit. Swapping a reaction edits `script.json`.

## Run it

```bash
cd ~/Desktop/vfx/app
npm install          # once
npm run dev          # opens the app with hot reload
```

The app finds the vfx folder automatically (this repo, or `~/Desktop/vfx`); otherwise it asks once.
Chat needs Claude Code installed and signed in: `npm install -g @anthropic-ai/claude-code`, then `claude` once.
The ElevenLabs voice needs the key in the vfx folder's `.env` (same as `MAKE-REEL.command`); the free voice needs
`./scripts/setup-free-voice.sh` once (or **Install & use** in the app).

## New reel flow (spec 0003)
`+ New reel` → `new-reel` (draft) → paste script → chat runs `scripts/rename-project.sh new-reel <topic>` and writes
`script.json` + cards + the TOPICS row (`bg: auto · cta: auto`) → app runs `build.mjs` (preview) → app runs
the voice run (`voice-take.mjs` → `voice-fx.mjs` → `build.mjs`: the picked engine's take + synced build) and fills the TOPICS row → tweak → Export.
The chat runs headless with only the commands in `ALLOWED` (`src/main/services/chat.ts`).

## Build the Mac app (Apple Silicon + Intel)

```bash
npm run dist:mac          # both → dist/vfx Studio-0.1.0-arm64.dmg and dist/vfx Studio-0.1.0-x64.dmg
npm run dist:mac:arm64    # only Apple Silicon
npm run dist:mac:x64      # only Intel
```

Open the `.dmg`, drag **vfx Studio** to Applications. The app isn't signed with an Apple Developer ID, so the first
time: right-click the app → **Open**. If macOS says it's damaged: `xattr -cr "/Applications/vfx Studio.app"`.

## Code map

```
src/main/            Electron main process
  index.ts           window (hiddenInset title bar), vfx:// protocol, IPC
  ipc.ts             all IPC handlers + file watching (reloads after builds/chat edits)
  services/
    protocol.ts      vfx://root/<path> → hyperframes/, input/, output/ only (no dotfiles, Range support) + preview bridge
    previewBridge.ts script injected into index.html so the app can seek the composition; its sounds aren't loaded (tested: npm test)
    timeline.ts      index.html → timeline clips + frame size (tested: npm test)
    projects.ts      list/read reels + long-forms, swap a line's reaction, new reel / new long-form (tested: npm test)
    media.ts         stickers / sfx / backgrounds / project files, Finder import
    overrides.ts     overrides.json read/write
    runner.ts        make / voice / build / render / review / setup-voice via the login shell
    voiceEngine.ts   a reel's voice engine (script.json), kept takes, free voice installed? (tested: npm test)
    chat.ts          Claude Code (stream-json) bridge
    usage.ts         ElevenLabs credits + Claude rate-limit parsing (tested: npm test)
    usageStore.ts    last usage readings (userData/usage.json), Claude ping, change events
    cleanup.ts       Clean up (output/<topic> folders) + Delete reel, measured first (tested: npm test)
    shell.ts         login-shell commands: streamed text, Stop ends everything they started (tested: npm test)
src/preload/         typed window.api
src/shared/types.ts  types shared by main + renderer
src/renderer/src/
  App.tsx            layout + wiring
  components/ui/     shadcn/ui
  components/editor/ TitleBar, NewLongformDialog, VoiceEngine, DeleteDialog, UsageBars, MediaBin, Preview, Timeline, Waveform, Inspector, Chat, RightPanel, RunConsole
  lib/audio.ts       decoded sounds, shared by playback and waveforms (why and how: docs/app-loading.md)
  hooks/             useVfx, usePlayback, useAudioEngine, useEdits, useRuns, useUsage, useVoiceEngine
```

Config (all TypeScript): `electron.vite.config.ts` (Vite + PostCSS/Tailwind), `tailwind.config.ts`,
`electron-builder.yml`, `scripts/ensure-deps.ts` (installs new packages before `dev`/`build`; needs Node ≥ 22.6).

Checks before committing: `npm run typecheck && npm test && npm run build`. The app is TypeScript-only — no `.js` files.
