import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AppInfo,
  ChatEvent,
  Fps,
  MediaItem,
  MediaLibrary,
  Originality,
  Overrides,
  ProjectDetail,
  ProjectSummary,
  RunEvent,
  RunKind,
  ThemeSource,
  CleanupPlan,
  CleanupResult,
  ReelDeletePlan,
  ThemeState,
  Usage,
  VoiceEngine,
  VoiceFx,
  VoiceInfo
} from '../shared/types'

// Theme before first paint: ask main for the saved theme synchronously, then tag <html> the moment the parser
// creates it (the preload runs before it exists). CSS reads html.dark / html.light — no flash, any platform.
const applyTheme = (dark: boolean): void => {
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.classList.toggle('light', !dark)
}
const initialTheme = ipcRenderer.sendSync('theme:initial') as ThemeState
if (document.documentElement) applyTheme(initialTheme.dark)
else
  new MutationObserver((_, obs) => {
    if (!document.documentElement) return
    applyTheme(initialTheme.dark)
    obs.disconnect()
  }).observe(document, { childList: true })
ipcRenderer.on('theme:changed', (_e, t: ThemeState) => applyTheme(t.dark))

const on = <T>(channel: string, cb: (payload: T) => void): (() => void) => {
  const fn = (_: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, fn)
  return () => ipcRenderer.removeListener(channel, fn)
}

const api = {
  /** export frame rate (30 / 60), saved across restarts */
  getFps: (): Promise<Fps> => ipcRenderer.invoke('fps:get'),
  setFps: (fps: Fps): Promise<Fps> => ipcRenderer.invoke('fps:set', fps),
  /** voice enhancer preset (brand.json "voiceFx"): warm (default) / clear / off */
  getVoiceFx: (): Promise<VoiceFx> => ipcRenderer.invoke('voicefx:get'),
  setVoiceFx: (fx: VoiceFx): Promise<VoiceFx> => ipcRenderer.invoke('voicefx:set', fx),
  getVoice: (project: string): Promise<VoiceInfo> => ipcRenderer.invoke('voice:get', project),
  setVoice: (project: string, choice: { engine: VoiceEngine; freeVoice?: string }): Promise<VoiceInfo> =>
    ipcRenderer.invoke('voice:set', project, choice),
  /** ElevenLabs credits + Claude plan limits (last readings; refresh asks the services again) */
  /** Clean up: measure every topic's folder in output/, then delete the confirmed ones */
  scanCleanup: (): Promise<CleanupPlan> => ipcRenderer.invoke('cleanup:scan'),
  runCleanup: (folders: string[]): Promise<CleanupResult> => ipcRenderer.invoke('cleanup:run', folders),
  /** Delete reel: everything of one reel (hyperframes/, input/, output/, remotion/) — measure, then delete */
  scanDeleteReel: (name: string): Promise<ReelDeletePlan | null> => ipcRenderer.invoke('reel:scanDelete', name),
  deleteReel: (name: string): Promise<CleanupResult> => ipcRenderer.invoke('reel:delete', name),
  getUsage: (): Promise<Usage> => ipcRenderer.invoke('usage:get'),
  refreshUsage: (which: 'eleven' | 'claude'): Promise<Usage> => ipcRenderer.invoke('usage:refresh', which),
  onUsage: (cb: (u: Usage) => void): (() => void) => on('usage:changed', cb),
  getTheme: (): Promise<ThemeState> => ipcRenderer.invoke('theme:get'),
  setTheme: (source: ThemeSource): Promise<ThemeState> => ipcRenderer.invoke('theme:set', source),
  onThemeChanged: (cb: (t: ThemeState) => void): (() => void) => on('theme:changed', cb),
  info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),
  chooseRoot: (): Promise<AppInfo> => ipcRenderer.invoke('app:chooseRoot'),
  listProjects: (): Promise<ProjectSummary[]> => ipcRenderer.invoke('projects:list'),
  getProject: (name: string): Promise<ProjectDetail> => ipcRenderer.invoke('projects:get', name),
  /** YouTube's repetitive / mass-produced rules for one reel (scripts/originality.mjs) */
  checkOriginality: (name: string): Promise<Originality | null> => ipcRenderer.invoke('projects:originality', name),
  /** + New reel: creates and returns the draft project name (new-reel, new-reel-2, …) */
  createProject: (): Promise<string> => ipcRenderer.invoke('projects:create'),
  /** New long-form: runs scripts/new-longform.sh with the title and the reels in order; returns the new project's name */
  createLongform: (title: string, reels: string[]): Promise<string> => ipcRenderer.invoke('projects:createLongform', title, reels),
  watchProject: (name: string): Promise<void> => ipcRenderer.invoke('projects:watch', name),
  onProjectChanged: (cb: (name: string) => void): (() => void) => on('project:changed', cb),
  setLineReaction: (name: string, line: number, react: string): Promise<void> =>
    ipcRenderer.invoke('projects:setReaction', name, line, react),
  media: (project?: string): Promise<MediaLibrary> => ipcRenderer.invoke('media:list', project),
  importFiles: (project: string, paths: string[]): Promise<MediaItem[]> => ipcRenderer.invoke('media:import', project, paths),
  /** absolute path of a file dropped from Finder */
  pathForFile: (file: File): string => webUtils.getPathForFile(file),
  getOverrides: (project: string): Promise<Overrides> => ipcRenderer.invoke('overrides:get', project),
  setOverrides: (project: string, o: Overrides): Promise<void> => ipcRenderer.invoke('overrides:set', project, o),
  /** show a file under output/ or hyperframes/ in Finder */
  reveal: (rel: string): Promise<void> => ipcRenderer.invoke('shell:reveal', rel),
  run: (kind: RunKind, project: string): Promise<string> => ipcRenderer.invoke('run:start', kind, project),
  stopRun: (runId: string): Promise<void> => ipcRenderer.invoke('run:stop', runId),
  onRun: (cb: (e: RunEvent) => void): (() => void) => on('run:event', cb),
  chat: (message: string, project: string | null, fresh: boolean): Promise<string> =>
    ipcRenderer.invoke('chat:send', message, project, fresh),
  stopChat: (): Promise<void> => ipcRenderer.invoke('chat:stop'),
  onChat: (cb: (e: ChatEvent) => void): (() => void) => on('chat:event', cb)
}

export type VfxApi = typeof api

contextBridge.exposeInMainWorld('api', api)
