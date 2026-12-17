import { useEffect, useRef } from 'react'
import type { Clip, ProjectDetail } from '../../../shared/types'
import type { Clock } from './usePlayback'
import { audioContext, decoded, keepDecoded } from '@/lib/audio'

const AUDIBLE = new Set(['voice', 'sfx', 'media'])
const audible = (c: Clip): boolean => !!c.src && AUDIBLE.has(c.track) && /\.(mp3|wav|m4a|aac)$/i.test(c.src)

/**
 * Plays the reel's sound while previewing: every voice / SFX / added-audio clip is scheduled with Web Audio
 * at its timeline position (with its media offset and volume), exactly like the render mixes them.
 * Re-scheduled on play and on every jump, so the voice always follows the playhead.
 */
export function useAudioEngine(project: ProjectDetail | null, clock: Clock, playing: boolean, seekId: number): void {
  const live = useRef<AudioScheduledSourceNode[]>([])

  // decode ahead when a project opens / changes
  useEffect(() => keepDecoded((project?.clips ?? []).filter(audible)), [project])

  useEffect(() => {
    const stop = (): void => {
      live.current.forEach((n) => {
        try {
          n.stop()
        } catch {
          /* already stopped */
        }
      })
      live.current = []
    }
    if (!playing || !project) return stop
    const ac = audioContext()
    ac.resume()
    let cancelled = false
    const from = clock.get()
    const t0 = ac.currentTime + 0.05
    const clips = project.clips.filter((c) => audible(c) && c.start + c.duration > from)
    clips.forEach(async (c) => {
      const buf = await decoded(c.src!, c.srcAt)
      if (!buf || cancelled) return
      const skip = Math.max(0, from - c.start)
      const offset = (c.mediaStart ?? 0) + skip
      const dur = Math.min(c.duration - skip, buf.duration - offset)
      if (dur <= 0) return
      const src = ac.createBufferSource()
      src.buffer = buf
      const gain = ac.createGain()
      gain.gain.value = c.volume ?? 1
      src.connect(gain).connect(ac.destination)
      src.start(t0 + Math.max(0, c.start - from), offset, dur)
      live.current.push(src)
    })
    return () => {
      cancelled = true
      stop()
    }
    // a jump while playing (start/end/±1s buttons, keys, scrubbing) stops the old sounds and re-schedules from there
  }, [playing, project, seekId, clock])
}
