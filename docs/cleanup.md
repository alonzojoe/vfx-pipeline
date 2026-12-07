# Clean up — free disk space in the reels folder

vfx Studio feature. Status: built (December 7, 2026).

## Why

Every export leaves a `review/` folder next to the reel's video in `output/<reel>/`. It holds a frame every second, the
beat frames and the report — about 1.7 MB per reel, and it is only needed while checking that render. After a few dozen
reels the reels folder carries tens of MB of old review frames. Clean up gives that space back in one click, without
touching anything a reel needs.

## Requirements

1. **Where:** the reel picker in the title bar (the list with your reel names) gets a **Clean up** button under
   "Your reels". It shows how much it would free, e.g. "Clean up · 44 MB".
2. **What it empties:** every **folder** inside each reel's folder in the reels folder — `output/<reel>/*/` (today
   that is `review/`). All folders of every reel, in one go.
3. **What it never touches:** files directly in `output/<reel>/` (the rendered video: `<reel>-final_edit.mp4`,
   `-final-edit.mp4` or `-FINAL.mp4`), and everything outside `output/` — scripts, voices, sources, `input/`,
   `hyperframes/`. A reel folder itself is never removed.
4. **Validation first:** before deleting anything, a confirmation dialog lists every folder that will be emptied, per
   reel, with its size, the total space it frees, and that it can't be undone (folders are deleted, not moved to the
   Trash). Nothing is deleted until **Clean up** in that dialog is pressed. **Cancel** or Escape closes it.
5. **Space it saves:** sizes are measured on disk (all files inside each folder, links not followed). The dialog and the
   button show them in KB/MB/GB; the result line says how much was freed.
6. **Safe by design:** the app main process re-checks each path at delete time. It only deletes a folder that sits
   exactly one level inside `output/<reel>/`, is a real folder (not a link), and was in the list Joe confirmed.
   Anything else is skipped.
7. **Not while busy:** Clean up is disabled while an export, review or other run is going, so it can't pull frames
   out from under a review.
8. **After:** the result is shown in the dialog ("Freed 44 MB from 26 reels") and the picker's size goes to 0. Running
   `./scripts/review.sh <reel>` makes a review folder again whenever one is needed.

## Plan

| Step | Where | What |
|---|---|---|
| 1 | `docs/cleanup.md` | This page: requirements and plan |
| 2 | `app/src/shared/types.ts` | `CleanupPlan` (reels → folders + bytes, total) and `CleanupResult` |
| 3 | `app/src/main/services/cleanup.ts` | `scanCleanup(root)` measures `output/<reel>/*/`; `runCleanup(root, folders)` re-checks and deletes only confirmed folders |
| 4 | `app/src/main/services/cleanup.test.ts` | Temp-folder tests: sizes, videos kept, links and stray paths refused |
| 5 | `app/src/main/ipc.ts`, `app/src/preload/index.ts` | `cleanup:scan`, `cleanup:run` |
| 6 | `app/src/renderer/src/lib/bytes.ts` | `formatBytes` for KB/MB/GB (+ test) |
| 7 | `app/src/renderer/src/components/editor/CleanupDialog.tsx` | The confirmation dialog: list, total, Cancel / Clean up, result |
| 8 | `TitleBar.tsx` + `App.tsx` | The **Clean up · size** button in the reel picker, disabled while a run is busy |
| 9 | READMEs, CLAUDE.md | Document it |

## Out of scope (for now)

- `hyperframes/<reel>/.hyperframes/` snapshot caches and `input/<reel>/voice/samples/` — small today; they can join the
  same dialog later as an extra section.
- Old videos: `render.sh` already keeps exactly one video per reel.
