// Run: npx tsx src/main/services/voiceEngine.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FREE_VOICES } from '../../shared/types'
import { getVoiceInfo, setVoiceChoice } from './voiceEngine'

const root = mkdtempSync(join(tmpdir(), 'vfx-voice-'))
const put = (rel: string, data: unknown): void => {
  mkdirSync(join(root, rel, '..'), { recursive: true })
  writeFileSync(join(root, rel), typeof data === 'string' ? data : JSON.stringify(data))
}
const script = (): { voice: Record<string, unknown>; lines: unknown[] } => JSON.parse(readFileSync(join(root, 'hyperframes/lake/script.json'), 'utf8'))

try {
  put('hyperframes/lake/script.json', { voice: { id: 'liam', model: 'm2', speed: 1.08 }, lines: [{ text: 'This is a lake.' }] })
  // no engine = ElevenLabs, Michael is the free default, nothing installed or kept yet
  assert.deepEqual(getVoiceInfo(root, 'lake'), { engine: 'elevenlabs', freeVoice: 'am_michael', installed: false, kept: [], elevenName: 'ElevenLabs voice', chars: 0, speed: 1.08 })

  // an ElevenLabs take with today's words, plus a kept free Adam take of the same words and an old one of other words
  put('input/lake/voice/script.words.json', { voice: 'liam', model: 'm2', text: 'This is a lake.' })
  put('input/lake/voice/takes/a1/script.words.json', { engine: 'free', voice: 'am_adam', text: 'This  is a lake.' })
  put('input/lake/voice/takes/b2/script.words.json', { engine: 'free', voice: 'am_puck', text: 'This is a pond.' })
  assert.deepEqual(getVoiceInfo(root, 'lake').kept.sort(), ['elevenlabs', 'free:am_adam'])
  assert.equal(getVoiceInfo(root, 'lake').chars, 15)

  // switching keeps every other voice setting and the lines
  const info = setVoiceChoice(root, 'lake', { engine: 'free', freeVoice: 'am_onyx' })
  assert.equal(info.engine, 'free')
  assert.equal(info.freeVoice, 'am_onyx')
  assert.deepEqual(script().voice, { id: 'liam', model: 'm2', speed: 1.08, engine: 'free', freeVoice: 'am_onyx' })
  put('hyperframes/lake/script.json', { ...script(), voice: { ...script().voice, name: 'Liam (ElevenLabs default — young)' } })
  assert.equal(getVoiceInfo(root, 'lake').elevenName, 'Liam')
  assert.equal(script().lines.length, 1)
  // back to ElevenLabs remembers the free voice for next time
  assert.deepEqual(setVoiceChoice(root, 'lake', { engine: 'elevenlabs' }).freeVoice, 'am_onyx')
  assert.equal(script().voice.engine, 'elevenlabs')

  assert.throws(() => setVoiceChoice(root, 'lake', { engine: 'free', freeVoice: 'zz_nobody' }), /Bad free voice/)
  // women and UK voices are free voices too
  assert.equal(setVoiceChoice(root, 'lake', { engine: 'free', freeVoice: 'bf_emma' }).freeVoice, 'bf_emma')
  assert.throws(() => setVoiceChoice(root, '../lake', { engine: 'free' }))

  // installed = the venv python + the Kokoro model
  put('tools/free-voice/.venv/bin/python', '')
  put('tools/free-voice/models/kokoro-v1.0.onnx', '')
  assert.equal(getVoiceInfo(root, 'lake').installed, true)
  // every voice in the picker has its ▶ sample and is in the script that makes them
  const repo = join(__dirname, '../../../..')
  const samplesScript = readFileSync(join(repo, 'scripts/free-voice-samples.sh'), 'utf8')
  for (const v of FREE_VOICES) {
    assert.ok(existsSync(join(repo, `input/general/voice/free-samples/${v.id}.mp3`)), `sample for ${v.id}`)
    assert.ok(samplesScript.includes(`${v.id}:${v.name}`), `${v.id} in free-voice-samples.sh`)
  }
  console.log('voiceEngine ✓')
} finally {
  rmSync(root, { recursive: true, force: true })
}
