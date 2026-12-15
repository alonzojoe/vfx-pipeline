// Run: npx tsx src/main/services/cleanup.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanable, deleteReel, runCleanup, scanCleanup, scanReel } from './cleanup'

const root = mkdtempSync(join(tmpdir(), 'vfx-cleanup-'))
const file = (rel: string, bytes: number): void => {
  mkdirSync(join(root, rel, '..'), { recursive: true })
  writeFileSync(join(root, rel), Buffer.alloc(bytes))
}
const has = (rel: string): boolean => {
  try {
    lstatSync(join(root, rel))
    return true
  } catch {
    return false
  }
}

async function main(): Promise<void> {
  // a vfx folder: three topics in output/, sources in hyperframes/ + input/, shared folders
  file('output/lake/lake-final_edit.mp4', 5000)
  file('output/lake/review/lake-final_edit/contact.jpg', 3000)
  file('output/wage/wage-final-edit.mp4', 4000)
  mkdirSync(join(root, 'output/new-reel'), { recursive: true }) // empty topic folder: still cleaned
  file('output/.DS_Store', 10)
  file('hyperframes/lake/script.json', 300)
  file('input/lake/voice/script.mp3', 9000)
  file('hyperframes/wage/script.json', 200)
  file('input/general/fonts/a.woff2', 700)
  symlinkSync(join(root, 'input/lake'), join(root, 'hyperframes/lake/assets')) // reel links never followed
  symlinkSync(join(root, 'input/general'), join(root, 'hyperframes/lake/general'))
  mkdirSync(join(root, 'remotion/public'), { recursive: true })
  symlinkSync(join(root, 'input/lake'), join(root, 'remotion/public/lake'))
  symlinkSync(join(root, 'input'), join(root, 'output/linked')) // a link in output/: never touched

  // ---- Clean up: every topic's whole output folder ----
  const plan = await scanCleanup(root)
  assert.deepEqual(plan.reels.map((r) => [r.name, r.bytes]), [['lake', 8000], ['wage', 4000], ['new-reel', 0]])
  assert.equal(plan.bytes, 12000)
  assert.equal(plan.reels[0].folders[0].path, 'output/lake')
  assert.equal(await cleanable(root, 'output/lake'), true)
  assert.equal(await cleanable(root, 'output/linked'), false)
  assert.equal(await cleanable(root, 'output/lake/review'), false)
  assert.equal(await cleanable(root, 'output/general'), false)
  assert.equal(await cleanable(root, 'input/lake'), false)
  assert.equal(await cleanable(root, 'output/..'), false)

  const res = await runCleanup(root, [...plan.reels.flatMap((r) => r.folders.map((f) => f.path)), 'output/linked', 'hyperframes/lake'])
  assert.deepEqual(res, { freed: 12000, removed: 3, reels: 3, skipped: ['output/linked', 'hyperframes/lake'] })
  for (const gone of ['output/lake', 'output/wage', 'output/new-reel']) assert.ok(!has(gone), `${gone} must be gone`)
  for (const kept of ['output/.DS_Store', 'output/linked', 'hyperframes/lake/script.json', 'input/lake/voice/script.mp3', 'input/general/fonts/a.woff2'])
    assert.ok(has(kept), `${kept} must stay`)

  // ---- Delete reel: one reel completely ----
  file('output/lake/lake-final_edit.mp4', 5000)
  const reel = await scanReel(root, 'lake')
  assert.ok(reel)
  assert.deepEqual(reel.parts.map((p) => p.path), ['hyperframes/lake', 'input/lake', 'output/lake', 'remotion/public/lake'])
  // files 300 + 9000 + 5000; the two links inside hyperframes/lake count only as links (a few bytes), never followed
  assert.ok(reel.bytes >= 14300 && reel.bytes < 14300 + 400, String(reel.bytes))
  assert.equal(await scanReel(root, 'general'), null) // shared folder, never a reel
  assert.equal(await scanReel(root, '../input'), null)
  assert.equal(await scanReel(root, 'nope'), null)

  const del = await deleteReel(root, 'lake')
  assert.deepEqual(del, { freed: reel.bytes, removed: 4, reels: 1, skipped: [] })
  for (const gone of ['hyperframes/lake', 'input/lake', 'output/lake', 'remotion/public/lake']) assert.ok(!has(gone), `${gone} must be gone`)
  // the other reel and shared files stay; links inside the reel were unlinked, not followed
  for (const kept of ['hyperframes/wage/script.json', 'input/general/fonts/a.woff2']) assert.ok(existsSync(join(root, kept)), `${kept} must stay`)
  assert.deepEqual(await deleteReel(root, 'lake'), { freed: 0, removed: 0, reels: 0, skipped: ['lake'] })

  assert.deepEqual(await scanCleanup(join(root, 'nowhere')), { reels: [], bytes: 0, folders: 0 })

  // ---- measured in parallel: deep folders with many files still add up exactly ----
  let want = 0
  for (let i = 0; i < 120; i++) {
    file(`output/deep/review/v${i % 3}/frames/${i % 7}/f${i}.jpg`, i + 1)
    want += i + 1
  }
  file('output/deep/deep-final_edit.mp4', 777)
  const deep = (await scanCleanup(root)).reels.find((r) => r.name === 'deep')
  assert.equal(deep?.bytes, want + 777)
  assert.deepEqual(await runCleanup(root, ['output/deep', 'output/deep']), { freed: want + 777, removed: 1, reels: 1, skipped: [] })
  assert.ok(!has('output/deep'))
  console.log('cleanup ✓')
}

main()
  .catch((e: unknown) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => rmSync(root, { recursive: true, force: true }))
