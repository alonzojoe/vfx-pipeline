import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_FREE_VOICE, FREE_VOICES } from '../../shared/types'
import type { FreeVoiceId, VoiceChoice, VoiceEngine, VoiceInfo } from '../../shared/types'
import { inside } from './paths'

// The reel's voice engine lives in its script.json "voice" block — the same place scripts/voice-take.mjs reads it, so the
// app and the CLI pipeline always agree. No "engine" = ElevenLabs (the default).
type VoiceBlock = { engine?: string; freeVoice?: string; id?: string; name?: string; speed?: number }
type Words = { engine?: string; voice?: string; text?: string }

const isFree = (v: string | undefined): v is FreeVoiceId => FREE_VOICES.some((f) => f.id === v)
const norm = (t: string | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim()
const readJson = <T>(f: string): T | null => {
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as T
  } catch {
    return null
  }
}

/** The free voice is installed once per Mac by scripts/setup-free-voice.sh (Kokoro + Parakeet in tools/free-voice). */
export function freeVoiceInstalled(root: string): boolean {
  return existsSync(join(root, 'tools/free-voice/.venv/bin/python')) && existsSync(join(root, 'tools/free-voice/models/kokoro-v1.0.onnx'))
}

function choiceOf(v: VoiceBlock): VoiceChoice {
  return { engine: v.engine === 'free' ? 'free' : 'elevenlabs', freeVoice: isFree(v.freeVoice) ? v.freeVoice : DEFAULT_FREE_VOICE }
}

export function getVoiceInfo(root: string, project: string): VoiceInfo {
  const script = readJson<{ voice?: VoiceBlock }>(inside(root, `hyperframes/${project}/script.json`))
  const v = script?.voice ?? {}
  // takes kept for the words the reel says now (the current take's words): switching to one of them is free
  const dir = inside(root, `input/${project}/voice`)
  const current = readJson<Words>(join(dir, 'script.words.json'))
  const takes: Words[] = current ? [current] : []
  const takesDir = join(dir, 'takes')
  if (existsSync(takesDir)) for (const k of readdirSync(takesDir)) takes.push(readJson<Words>(join(takesDir, k, 'script.words.json')) ?? {})
  const kept = new Set<string>()
  for (const w of takes) {
    if (!current || norm(w.text) !== norm(current.text)) continue
    if ((w.engine ?? 'elevenlabs') === 'free') kept.add(`free:${w.voice}`)
    else if (!v.id || w.voice === v.id) kept.add('elevenlabs')
  }
  // "Liam (ElevenLabs default — …)" → "Liam"
  const elevenName = (v.name ?? '').split(/[\s(]/)[0] || 'ElevenLabs voice'
  return { ...choiceOf(v), installed: freeVoiceInstalled(root), kept: [...kept], elevenName, chars: norm(current?.text).length,
    speed: typeof v.speed === 'number' && v.speed > 0 ? v.speed : 1.08 }
}

/** Saves the engine (and free voice) into the reel's script.json; the next voice run makes or brings back that take. */
export function setVoiceChoice(root: string, project: string, choice: { engine: VoiceEngine; freeVoice?: string }): VoiceInfo {
  if (choice.engine !== 'elevenlabs' && choice.engine !== 'free') throw new Error(`Bad voice engine: ${String(choice.engine)}`)
  if (choice.freeVoice !== undefined && !isFree(choice.freeVoice)) throw new Error(`Bad free voice: ${choice.freeVoice}`)
  const file = inside(root, `hyperframes/${project}/script.json`)
  const script = JSON.parse(readFileSync(file, 'utf8')) as { voice?: VoiceBlock }
  const v = script.voice ?? {}
  script.voice = { ...v, engine: choice.engine, freeVoice: choice.freeVoice ?? (isFree(v.freeVoice) ? v.freeVoice : DEFAULT_FREE_VOICE) }
  writeFileSync(file, JSON.stringify(script, null, 2) + '\n')
  return getVoiceInfo(root, project)
}
