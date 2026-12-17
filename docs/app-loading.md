# How vfx Studio loads, and how to keep it fast

Status: built December 17, 2026.

## Before and after

The built app on Joe's Mac with 7 reels, opening a 54 s reel. Times are from launch, medians of 6 runs.

| | Before | After |
|---|---|---|
| Reel on screen | 530 ms | **368 ms** |
| Preview ready | 780 ms | **543 ms** |
| Reel on screen when the login shell takes 1 s longer (simulated, 3 runs) | 1,534 ms | **366 ms** |
| Files read when a reel opens | 237 | **84** |
| Files read again after a rebuild | 107 | **18** |

The window itself appears as fast as before (~0.35 s); that part is Electron starting.

## What was slow

| Cause | Fix | Where |
|---|---|---|
| The reel list waited for "is Claude Code installed?", which starts a login shell. A heavy `.zprofile` made every launch wait. | The check starts with the app and runs once. The reels load beside it. The chat shows its install steps only once the answer is no. | `main/index.ts`, `services/shell.ts`, `useVfx.ts` |
| The open reel waited for the media library (1,000+ sounds). | The reel shows as soon as it's read; the media bin fills in right after. | `useVfx.ts` |
| The preview loaded the composition **twice** for every reel: once with the old key, then again with a new one. | The preview URL is the build itself (`?v=<builtAt>`), so one build = one load. | `Preview.tsx` |
| The preview downloaded every voice and sound clip, then muted them (the app plays the sound itself). | The previewed page gets `preload="none"` on its `<audio>`. Renders read the file from disk and don't change. | `services/previewBridge.ts` |
| `settings.json` was read again for every file the preview loads, and each file was looked up three times. | Settings are read once; one lookup per file. | `services/settings.ts`, `services/protocol.ts` |
| Every voice clip on the timeline watched the theme by itself (18 watchers). | The timeline watches once and passes the color down. | `Waveform.tsx`, `Timeline.tsx` |
| Every rebuild and timeline edit fetched and decoded all sounds again, and the voice waveform decoded the voice a second time. | One cache of decoded sounds, shared by playback and waveforms. | `lib/audio.ts` |

## Bugs fixed on the way

| Bug | Cause | Fix |
|---|---|---|
| After **Regenerate voice** the timeline kept the **old** waveform until the app was reopened. | A new take keeps the name `script.mp3`, and waveforms were remembered by name only. | Clips carry `srcAt` (when their file last changed); waveforms and sounds are cached by name + `srcAt`. |
| Switching **Rendered** off showed the first frame while the playhead stood elsewhere. | The preview still counted as ready while it loaded again, so it was never told where to go. | It's not ready until it has loaded, then it seeks to the playhead. |
| "No project yet" flashed at every launch. | It also showed while the reels were still loading. | It shows only when there really is no reel. |
| A reel that couldn't be read gave no reason, and the previous reel stayed on screen. | The error was kept but never shown. | The preview says "Couldn't open this reel" and why. |
| **Stop** left the work running (seen with a test command). | Only the shell was stopped, not what it had started. | Every run is its own process group, and Stop ends the group. |
| `→`, `…` or accents could turn into `���` in the chat and run logs. The chat follows a new reel's rename by its `→`. | Output was decoded chunk by chunk. | Output is decoded as a stream (`services/shell.ts`). |

## Rules for new code

1. **Don't chain what can run side by side.** Nothing on the way to the open reel waits for a shell, the network or the
   media library.
2. **Cache files by name + `srcAt`,** never by name alone. Voices are re-made under the same name.
3. **The preview reloads only when `builtAt` changes.** Don't add a counter to its key.
4. **The sound cache holds the open reel only** (`keepDecoded`), so memory doesn't grow with every reel opened.

## Checked

- `npm test`: `previewBridge.test.ts` (sounds not preloaded, bridge added once), `projects.test.ts` (a new take changes
  only the voice's `srcAt`), `shell.test.ts` (a split `→` arrives whole, Stop ends what the shell started).
- In the real app, on a copy of the vfx folder: play schedules the same 67 sounds as before, all 18 voice waveforms draw,
  and a new voice take redraws them after fetching only the voice.

## Tried, not kept

- Minifying the window's code (650 → 342 KB) changed the launch by 10 ms or less, within the noise.
- Caching the media library scan: it takes ~8 ms, nearly all of it listing folders, and nothing waits for it any more.
