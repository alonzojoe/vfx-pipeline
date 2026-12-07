// Run: npx tsx src/main/services/cleanup.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanable, runCleanup, scanCleanup } from './cleanup'

const root = mkdtempSync(join(tmpdir(), 'vfx-cleanup-'))
const file = (rel: string, bytes: number): void => {
  mkdirSync(join(root, rel, '..'), { recursive: true })
  writeFileSync(join(root, rel), Buffer.alloc(bytes))
}

async function main(): Promise<void> {
  // two reels with review frames, one reel with only a video, a source folder outside output/
  file('output/lake/lake-final_edit.mp4', 5000)
  file('output/lake/review/lake-final_edit/contact.jpg', 3000)
  file('output/lake/review/lake-final_edit/beats.jpg', 1000)
  file('output/wage/wage-final-edit.mp4', 4000)
  file('output/wage/review/wage-final-edit/REPORT.md', 500)
  file('output/money/money-FINAL.mp4', 2000)
  file('input/lake/voice/script.mp3', 9000)
  file('elsewhere/secret.txt', 10)
  symlinkSync(join(root, 'input'), join(root, 'output', 'money', 'linked')) // a link, never followed or deleted

  const plan = await scanCleanup(root)
  assert.equal(plan.folders, 2)
  assert.equal(plan.bytes, 4500)
  assert.deepEqual(plan.reels.map((r) => [r.name, r.bytes]), [['lake', 4000], ['wage', 500]]) // biggest first
  assert.equal(plan.reels[0].folders[0].path, 'output/lake/review')

  // only output/<reel>/<folder>, real folders
  assert.equal(await cleanable(root, 'output/lake/review'), true)
  assert.equal(await cleanable(root, 'output/lake'), false)
  assert.equal(await cleanable(root, 'output/lake/lake-final_edit.mp4'), false)
  assert.equal(await cleanable(root, 'output/money/linked'), false)
  assert.equal(await cleanable(root, 'output/../input/lake'), false)
  assert.equal(await cleanable(root, 'input/lake/voice'), false)
  assert.equal(await cleanable(root, '/etc/x/y'), false)

  // delete what was confirmed; anything sneaked into the list is skipped
  const res = await runCleanup(root, [...plan.reels.flatMap((r) => r.folders.map((f) => f.path)), 'output/money/linked', 'elsewhere/secret.txt'])
  assert.deepEqual(res, { freed: 4500, removed: 2, reels: 2, skipped: ['output/money/linked', 'elsewhere/secret.txt'] })
  assert.ok(!existsSync(join(root, 'output/lake/review')))
  for (const kept of ['output/lake/lake-final_edit.mp4', 'output/wage/wage-final-edit.mp4', 'output/money/money-FINAL.mp4', 'input/lake/voice/script.mp3', 'elsewhere/secret.txt'])
    assert.ok(existsSync(join(root, kept)), `${kept} must stay`)
  assert.equal((await scanCleanup(root)).bytes, 0)

  // no output folder at all
  assert.deepEqual(await scanCleanup(join(root, 'nowhere')), { reels: [], bytes: 0, folders: 0 })
  console.log('cleanup ✓')
}

main()
  .catch((e: unknown) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => rmSync(root, { recursive: true, force: true }))
