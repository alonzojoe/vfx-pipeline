import { decoded } from './audio'

/** Peak data for an audio file: max |sample| per 10 ms, cached per file + last change (a new voice take redraws). */
const cache = new Map<string, Promise<{ peaks: Float32Array; rate: number } | null>>()
const RATE = 100

export function peaksOf(src: string, at?: number): Promise<{ peaks: Float32Array; rate: number } | null> {
  const key = `${src}@${at}`
  let p = cache.get(key)
  if (!p) {
    p = decoded(src, at)
      .then((buf) => {
        if (!buf) throw new Error(`can't decode ${src}`)
        const data = buf.getChannelData(0)
        const step = Math.max(1, Math.floor(buf.sampleRate / RATE))
        const peaks = new Float32Array(Math.ceil(data.length / step))
        for (let i = 0; i < peaks.length; i++) {
          let m = 0
          for (let j = i * step, end = Math.min(data.length, j + step); j < end; j++) m = Math.max(m, Math.abs(data[j]))
          peaks[i] = m
        }
        return { peaks, rate: RATE }
      })
      .catch(() => {
        cache.delete(key)
        return null
      })
    cache.set(key, p)
  }
  return p
}
