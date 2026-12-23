// Run: npx tsx src/main/services/projects.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getProject, listProjects } from './projects'

const root = mkdtempSync(join(tmpdir(), 'vfx-projects-'))
const file = (rel: string, text: string, at: number): void => {
  mkdirSync(join(root, rel, '..'), { recursive: true })
  writeFileSync(join(root, rel), text)
  utimesSync(join(root, rel), at, at) // seconds
}

try {
  file('hyperframes/lake/script.json', '{"lines":[{"text":"hi"}]}', 100)
  file('input/lake/voice/script.mp3', 'take 1', 200)
  file('input/general/sfx/pop.mp3', 'pop', 50)
  file(
    'hyperframes/lake/index.html',
    `<audio id="voice-1" src="assets/voice/script.mp3" data-start="0" data-duration="1">
     <audio id="sfx-1-pop" src="general/sfx/pop.mp3" data-start="0" data-duration="1">
     <audio id="sfx-2-gone" src="general/sfx/gone.mp3" data-start="0" data-duration="1">`,
    300
  )
  const at = (): (number | undefined)[] => getProject(root, 'lake').clips.map((c) => c.srcAt)
  assert.deepEqual(at(), [200_000, 50_000, 0]) // a missing file is 0, not an error

  // a new take under the same name changes only the voice's srcAt
  file('input/lake/voice/script.mp3', 'take 2', 400)
  assert.deepEqual(at(), [400_000, 50_000, 0])

  // a long-form (longform.json, no script.json) is listed, 16:9, never a draft, and its lines object isn't script lines
  file('hyperframes/mixups/longform.json', '{"title":"Mix-ups","chapters":[{"reel":"lake"}],"lines":{"intro":"Hi"}}', 500)
  file('hyperframes/mixups/index.html', '<div id="root" data-composition-id="main" data-duration="90" data-width="1920" data-height="1080"></div>', 600)
  const lf = listProjects(root).find((p) => p.name === 'mixups')
  assert.ok(lf && lf.longform && !lf.draft && lf.title === 'Mix-ups')
  const d = getProject(root, 'mixups')
  assert.deepEqual([d.width, d.height, d.lines.length], [1920, 1080, 0])
  const reel = getProject(root, 'lake')
  assert.deepEqual([reel.longform, reel.width, reel.height], [false, 1080, 1920])

  // only a finished render counts as FINAL (a stray mp4 still plays as the rendered video)
  file('output/lake/lake-preview.mp4', 'x', 700)
  assert.ok(!getProject(root, 'lake').hasFinal && getProject(root, 'lake').finalUrl)
  file('output/lake/lake-final-edit.mp4', 'x', 700)
  assert.ok(getProject(root, 'lake').hasFinal)
} finally {
  rmSync(root, { recursive: true, force: true })
}

console.log('projects ✓')
