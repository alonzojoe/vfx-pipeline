import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, MediaLibrary, ProjectDetail, ProjectSummary } from '../../../shared/types'

/** App-wide data from the main process: vfx folder, projects, the open project and its media. */
export function useVfx() {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [current, setCurrent] = useState<string | null>(null)
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [media, setMedia] = useState<MediaLibrary | null>(null)
  const [listed, setListed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadProjects = useCallback(async () => {
    const list = await window.api.listProjects()
    setProjects(list)
    setListed(true)
    setCurrent((c) => (c && list.some((p) => p.name === c) ? c : (list[0]?.name ?? null)))
  }, [])

  const reload = useCallback(async () => {
    if (!current) return setProject(null), setError(null)
    try {
      // the reel shows as soon as it's read; the media bin (1,000+ sounds) fills in right after
      await Promise.all([window.api.getProject(current).then(setProject), window.api.media(current).then(setMedia)])
      setError(null)
    } catch (e) {
      setError(String((e as Error).message ?? e))
      setProject((p) => (p?.name === current ? p : null)) // never show the previous reel under this one's name
    }
  }, [current])

  useEffect(() => {
    // side by side: info waits for the Claude check, the reels don't have to (no vfx folder yet → App asks for one)
    window.api.info().then(setInfo)
    loadProjects().catch((e) => setError(String(e)))
  }, [loadProjects])

  useEffect(() => {
    reload()
    if (current) window.api.watchProject(current)
  }, [current, reload])

  useEffect(() => window.api.onProjectChanged((name) => name === current && reload()), [current, reload])

  const chooseRoot = useCallback(async () => {
    const i = await window.api.chooseRoot()
    setInfo(i)
    setError(null)
    if (i.root) await loadProjects()
  }, [loadProjects])

  /** optimistic local edit of the open project (the rebuild then replaces it with the real result) */
  const patch = useCallback((fn: (p: ProjectDetail) => ProjectDetail) => setProject((p) => (p ? fn(p) : p)), [])

  /** still reading the reel list or the open reel */
  const loading = !listed || (!!current && !project)

  return { info, projects, current, setCurrent, project, media, loading, error, reload, loadProjects, chooseRoot, setMedia, patch }
}
