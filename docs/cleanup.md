# Clean up and Delete reel — free disk space

vfx Studio feature. Status: built (Clean up December 7, 2026; whole-folder Clean up and Delete reel December 8; fresh reel list and
parallel measuring December 15).

## Why

Every topic leaves a folder in `output/` (its exported video + review frames, ~6–10 MB each), and finished or abandoned
reels keep their whole project around. vfx Studio gives that space back in two ways, each behind a validation that
shows exactly what goes and how much storage it frees.

## Requirements

### Clean up — all topic folders (reel list, under "Your reels")

1. The last row of the reel picker reads **Clean up** with the total it would free (e.g. "250 MB").
2. It deletes **every topic's whole folder in `output/`** — `output/<topic>/` with everything in it (the video, the
   `review/` frames, anything else), including empty topic folders.
3. It never touches `hyperframes/`, `input/` (scripts, cards, voices, media), shared folders, links, or loose files in
   `output/` (`.DS_Store`). Every reel can be exported again afterwards.

### Delete reel — the open reel ("Delete <reel>…" in the reel picker menu)

4. "Delete <reel>…" sits at the bottom of the reel picker menu, under Clean up (until Dec 16 it was a trash button
   beside the reel name). It deletes **the open reel completely**:
   `hyperframes/<reel>/` (script, cards, build), `input/<reel>/` (voice, media), `output/<reel>/` (video, review), and
   its Remotion edit (`remotion/src/projects/<reel>/`, `remotion/public/<reel>` link) when it has one.
5. Afterwards the reel is gone from the list and the app opens the next reel. `TOPICS.md` keeps its row (topic history
   for the originality check).
6. Shared folders can never be deleted this way (`general`, `vendor`, `node_modules`, `public`, `_template`, anything
   with a dot or slash in its name).

### Both

7. **Validation first:** a confirmation lists every folder that will be deleted with its size, the total storage it
   frees, and that it can't be undone (deleted, not moved to the Trash). Nothing is deleted until the red
   **Delete · size** button is pressed; Cancel, Escape or a click outside closes it.
8. **Storage it saves:** sizes are measured on disk (every file inside, links counted as links and never followed);
   shown in KB / MB / GB. The result says how much was freed.
9. **Safe by design:** the main process re-checks every path right before deleting it — Clean up only exactly
   `output/<topic>` real folders from the confirmed list, Delete reel only that reel's own folders (re-scanned). Links
   are unlinked, never followed.
10. **Not while busy:** both are disabled while an export, review or other run is going.
11. **The list tells the truth afterwards:** once a Clean up finishes, the reel list and the open reel are read
    again — cleaned topics drop their green dot and "FINAL rendered" (they read "voice ready"), and the preview's
    Rendered switch has no video left to play. The picker also re-reads every reel's state each time it opens, so
    renders and clean-ups done outside the app (Terminal, the chat) show up too (~1 ms for 30 reels).
12. **Fast:** folders are measured, and Clean up's folders deleted, in parallel. 30 topics with 300 review frames each
    (9,000 files): measuring 316 → 98 ms, deleting 254 → 162 ms. Real topics (a video + 3 review files) take ~15 ms.

## Bugs fixed

| When | Bug | Fix |
|---|---|---|
| Dec 15 | After Clean up the reel list still showed every cleaned topic as **FINAL rendered** (green dot): only Delete reel reloaded the list. | `onCleanedUp` reloads the list and the open reel; the picker also reloads on every open. Reproduced and checked by driving the real app (old code: still FINAL; new: voice ready). |

## Plan

| Step | Where | What |
|---|---|---|
| 1 | `docs/cleanup.md` | This page |
| 2 | `app/src/shared/types.ts` | `CleanupPlan`, `CleanupResult`, `ReelDeletePlan` |
| 3 | `app/src/main/services/cleanup.ts` | `scanCleanup` / `runCleanup` (topic folders), `scanReel` / `deleteReel` (one reel) |
| 4 | `app/src/main/services/cleanup.test.ts` | Temp-folder tests: what goes, what stays, links and stray paths refused |
| 5 | `app/src/main/ipc.ts`, `app/src/preload/index.ts` | `cleanup:scan`, `cleanup:run`, `reel:scanDelete`, `reel:delete` |
| 6 | `app/src/renderer/src/lib/bytes.ts` | `formatBytes` (+ test) |
| 7 | `app/src/renderer/src/components/editor/DeleteDialog.tsx` | The validation dialog both use |
| 8 | `TitleBar.tsx` + `App.tsx` | Clean up row in the reel list; trash button beside the reel name; reload + open the next reel after a delete |
| 9 | READMEs, CLAUDE.md | Document it |
| 10 | `TitleBar.tsx` + `App.tsx` | Reload the list and the open reel after a Clean up; reload the list when the picker opens |
| 11 | `cleanup.ts` | Measure and delete in parallel (+ a deep-folder test) |

## Out of scope (for now)

- Deleting several reels at once (one at a time from the reel picker for now).
- Removing the reel's `TOPICS.md` row (kept on purpose: the originality check needs the history).
