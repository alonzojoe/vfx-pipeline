import { useCallback, useEffect, useState } from 'react'
import type { VoiceChoice, VoiceInfo } from '../../../shared/types'

/** The open reel's voice engine (script.json "voice.engine"); re-read whenever `reload` changes (e.g. after a run). */
export function useVoiceEngine(project: string | null, reload: unknown) {
  const [info, setInfo] = useState<VoiceInfo | null>(null)
  useEffect(() => {
    if (!project) return setInfo(null)
    let live = true
    window.api
      .getVoice(project)
      .then((i) => live && setInfo(i))
      .catch(() => live && setInfo(null))
    return () => {
      live = false
    }
  }, [project, reload])
  const save = useCallback(
    async (c: VoiceChoice): Promise<VoiceInfo | null> => {
      if (!project) return null
      const i = await window.api.setVoice(project, c)
      setInfo(i)
      return i
    },
    [project]
  )
  return { info, save }
}
