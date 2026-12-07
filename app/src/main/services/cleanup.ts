import { lstat, readdir, rm } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { CleanupPlan, CleanupResult } from '../../shared/types'

/**
 * Clean up (docs/cleanup.md): empties every folder inside each reel's folder in output/ — the review/ frames an export
 * leaves next to the video. Files directly in output/<reel>/ (the video) and everything outside output/ are never
 * touched. Plain Node, no Electron: tested by cleanup.test.ts.
 */

/** Bytes on disk of a folder: every file inside, links counted as links (never followed). */
export async function folderBytes(dir: string): Promise<number> {
  let total = 0
  let entries: import('node:fs').Dirent[]
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const e of entries) {
    const p = join(dir, e.name)
    if (e.isDirectory()) total += await folderBytes(p)
    else {
      try {
        total += (await lstat(p)).size
      } catch {
        // gone meanwhile
      }
    }
  }
  return total
}

/** What Clean up would empty, per reel, biggest reels first. */
export async function scanCleanup(root: string): Promise<CleanupPlan> {
  const out = join(root, 'output')
  const reels: CleanupPlan['reels'] = []
  let reelDirs: import('node:fs').Dirent[] = []
  try {
    reelDirs = await readdir(out, { withFileTypes: true })
  } catch {
    return { reels: [], bytes: 0, folders: 0 }
  }
  for (const r of reelDirs) {
    if (!r.isDirectory() || r.name.startsWith('.')) continue
    const inner = await readdir(join(out, r.name), { withFileTypes: true }).catch(() => [])
    const folders = []
    for (const f of inner) {
      if (!f.isDirectory()) continue // files (the video, .DS_Store) stay; links are not folders here
      const rel = ['output', r.name, f.name].join('/')
      folders.push({ path: rel, bytes: await folderBytes(join(out, r.name, f.name)) })
    }
    if (folders.length) reels.push({ name: r.name, folders, bytes: folders.reduce((s, f) => s + f.bytes, 0) })
  }
  reels.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
  return { reels, bytes: reels.reduce((s, r) => s + r.bytes, 0), folders: reels.reduce((s, r) => s + r.folders.length, 0) }
}

/**
 * Is `rel` a folder Clean up may delete? Exactly output/<reel>/<folder> (three parts, no "." / ".." parts), and on disk
 * a real folder — not a link — whose parent is a real folder too.
 */
export async function cleanable(root: string, rel: string): Promise<boolean> {
  const parts = rel.split('/')
  if (parts.length !== 3 || parts[0] !== 'output' || parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\'))) return false
  const abs = join(root, ...parts)
  const back = relative(join(root, 'output'), abs).split(sep)
  if (back.length !== 2 || back[0] === '..') return false
  try {
    const [reel, folder] = await Promise.all([lstat(join(root, 'output', parts[1])), lstat(abs)])
    return reel.isDirectory() && folder.isDirectory()
  } catch {
    return false
  }
}

/** Delete the folders Joe confirmed — each one re-checked first; anything that no longer qualifies is skipped. */
export async function runCleanup(root: string, confirmed: string[]): Promise<CleanupResult> {
  let freed = 0
  let removed = 0
  const reels = new Set<string>()
  const skipped: string[] = []
  for (const rel of [...new Set(confirmed)]) {
    if (!(await cleanable(root, rel))) {
      skipped.push(rel)
      continue
    }
    const abs = join(root, ...rel.split('/'))
    const bytes = await folderBytes(abs)
    try {
      await rm(abs, { recursive: true, force: false })
      freed += bytes
      removed += 1
      reels.add(rel.split('/')[1])
    } catch {
      skipped.push(rel)
    }
  }
  return { freed, removed, reels: reels.size, skipped }
}
