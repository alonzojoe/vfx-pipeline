import { lstat, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { CleanupPlan, CleanupResult, ReelDeletePlan } from '../../shared/types'

/**
 * Clean up and Delete reel (docs/cleanup.md). Plain Node, no Electron: tested by cleanup.test.ts.
 * - Clean up: deletes every topic's whole folder in output/ (its video + review frames). Scripts, cards, voices stay,
 *   so any reel can be exported again.
 * - Delete reel: deletes one reel completely — hyperframes/<reel>, input/<reel>, output/<reel>, and its Remotion edit.
 * Both are measured first, shown to Joe for confirmation, and every path is re-checked right before it is deleted.
 */

/** A reel folder name: the same slug rule as projects, and never a shared/template folder. */
const RESERVED = new Set(['general', 'vendor', 'node_modules', 'public'])
export const reelName = (n: string): boolean => /^[a-z0-9][\w-]{0,79}$/i.test(n) && !RESERVED.has(n)

/** Bytes on disk of a folder: every file inside, links counted as links (never followed). Files and subfolders are
 * measured in parallel — one after another took ~0.3 s for 30 topics with 300 review frames each. */
export async function folderBytes(dir: string): Promise<number> {
  let entries: import('node:fs').Dirent[]
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  const sizes = await Promise.all(
    entries.map((e) => {
      const p = join(dir, e.name)
      if (e.isDirectory()) return folderBytes(p)
      return lstat(p).then(
        (st) => st.size,
        () => 0 // gone meanwhile
      )
    })
  )
  return sizes.reduce((a, b) => a + b, 0)
}

const kind = async (abs: string): Promise<'dir' | 'link' | null> => {
  try {
    const st = await lstat(abs)
    return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : null
  } catch {
    return null
  }
}

/** Every topic folder in output/ that Clean up would delete, biggest first. */
export async function scanCleanup(root: string): Promise<CleanupPlan> {
  const out = join(root, 'output')
  let dirs: import('node:fs').Dirent[] = []
  try {
    dirs = await readdir(out, { withFileTypes: true })
  } catch {
    return { reels: [], bytes: 0, folders: 0 }
  }
  const reels: CleanupPlan['reels'] = await Promise.all(
    dirs
      .filter((d) => d.isDirectory() && reelName(d.name)) // links, files (.DS_Store) and odd names stay
      .map(async (d) => {
        const bytes = await folderBytes(join(out, d.name))
        return { name: d.name, folders: [{ path: `output/${d.name}`, bytes }], bytes }
      })
  )
  reels.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
  return { reels, bytes: reels.reduce((s, r) => s + r.bytes, 0), folders: reels.length }
}

/** May Clean up delete `rel`? Exactly output/<reel>, a real folder (not a link). */
export async function cleanable(root: string, rel: string): Promise<boolean> {
  const parts = rel.split('/')
  if (parts.length !== 2 || parts[0] !== 'output' || !reelName(parts[1])) return false
  return (await kind(join(root, 'output', parts[1]))) === 'dir'
}

/** Delete the output folders Joe confirmed — each re-checked first; anything that no longer qualifies is skipped.
 * The folders are measured and deleted in parallel (each one is its own topic, nothing is shared). */
export async function runCleanup(root: string, confirmed: string[]): Promise<CleanupResult> {
  const done = await Promise.all(
    [...new Set(confirmed)].map(async (rel) => {
      if (!(await cleanable(root, rel))) return { rel, bytes: -1 }
      const abs = join(root, ...rel.split('/'))
      const bytes = await folderBytes(abs)
      try {
        await rm(abs, { recursive: true })
        return { rel, bytes }
      } catch {
        return { rel, bytes: -1 }
      }
    })
  )
  const ok = done.filter((d) => d.bytes >= 0)
  const skipped = done.filter((d) => d.bytes < 0).map((d) => d.rel)
  return { freed: ok.reduce((s, d) => s + d.bytes, 0), removed: ok.length, reels: ok.length, skipped }
}

/** Where one reel lives. A link there (e.g. remotion/public/<reel> → input/<reel>) is removed as a link only. */
const REEL_PLACES = ['hyperframes', 'input', 'output', 'remotion/src/projects', 'remotion/public']

/** Everything Delete reel would remove for `name`, with sizes. Null when it isn't a reel (no hyperframes/<name>). */
export async function scanReel(root: string, name: string): Promise<ReelDeletePlan | null> {
  if (!reelName(name) || (await kind(join(root, 'hyperframes', name))) !== 'dir') return null
  // all five places measured at once (input/<reel> with its voice takes is usually the big one)
  const found = await Promise.all(
    REEL_PLACES.map(async (place) => {
      const abs = join(root, ...place.split('/'), name)
      const k = await kind(abs)
      return k ? { path: `${place}/${name}`, bytes: k === 'dir' ? await folderBytes(abs) : 0 } : null
    })
  )
  const parts = found.filter((p): p is { path: string; bytes: number } => !!p)
  return { name, parts, bytes: parts.reduce((s, p) => s + p.bytes, 0) }
}

/** Delete one reel completely — re-scanned right now, so only its own folders (and links) can go. */
export async function deleteReel(root: string, name: string): Promise<CleanupResult> {
  const plan = await scanReel(root, name)
  if (!plan) return { freed: 0, removed: 0, reels: 0, skipped: [name] }
  let freed = 0
  let removed = 0
  const skipped: string[] = []
  for (const part of plan.parts) {
    const abs = join(root, ...part.path.split('/'))
    try {
      await rm(abs, { recursive: (await kind(abs)) === 'dir' }) // a link is unlinked, never followed
      freed += part.bytes
      removed += 1
    } catch {
      skipped.push(part.path)
    }
  }
  return { freed, removed, reels: skipped.length < plan.parts.length ? 1 : 0, skipped }
}
