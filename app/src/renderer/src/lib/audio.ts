import type { Clip } from '../../../shared/types'
import { vfxUrlOf } from './vfx'

let ctx: AudioContext | null = null
/** The app's one AudioContext: decodes every sound and plays the preview. */
export const audioContext = (): AudioContext => (ctx ??= new AudioContext())

/** Decoded sounds by file + last change, shared by playback and the waveforms: a rebuild decodes only what changed. */
const cache = new Map<string, Promise<AudioBuffer | null>>()
const keyOf = (src: string, at = 0): string => `${src}@${at}`

export function decoded(src: string, at?: number): Promise<AudioBuffer | null> {
  const key = keyOf(src, at)
  let p = cache.get(key)
  if (!p) {
    p = fetch(vfxUrlOf(src), { cache: 'no-store' }) // a re-processed voice keeps its file name
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => audioContext().decodeAudioData(b))
      .catch(() => {
        cache.delete(key) // e.g. still being written: the next use tries again
        return null
      })
    cache.set(key, p)
  }
  return p
}

/** Decode these clips' sounds ahead of playback and forget every other one (the last reel's, an old voice take). */
export function keepDecoded(clips: Clip[]): void {
  const keys = new Set(clips.map((c) => keyOf(c.src!, c.srcAt)))
  for (const k of cache.keys()) if (!keys.has(k)) cache.delete(k)
  clips.forEach((c) => void decoded(c.src!, c.srcAt))
}
