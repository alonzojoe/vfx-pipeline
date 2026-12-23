import { BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { existsSync, watch, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import type { AppInfo, Fps, Overrides, RunKind, ThemeSource, Usage, VoiceEngine, VoiceFx } from '../shared/types'
import { importFiles, mediaLibrary } from './services/media'
import { readOverrides, writeOverrides } from './services/overrides'
import { inside, projectName } from './services/paths'
import { createLongform, createProject, getProject, listProjects, setLineReaction } from './services/projects'
import { getFps, getRoot, getTheme, setFps, setRoot, setTheme } from './services/settings'
import { themeState, windowBackground } from './services/theme'
import { hasClaude } from './services/shell'
import { RUN_KINDS, startRun, stopRun } from './services/runner'
import { sendChat, stopChat } from './services/chat'
import { getVoiceFx, setVoiceFx } from './services/voiceFx'
import { getVoiceInfo, setVoiceChoice } from './services/voiceEngine'
import { checkOriginality } from './services/originality'
import { getUsage, onUsage, pingClaude, refreshEleven } from './services/usageStore'
import { deleteReel, runCleanup, scanCleanup, scanReel } from './services/cleanup'

const need = (): string => {
  const r = getRoot()
  if (!r) throw new Error('Choose your vfx folder first')
  return r
}

let watchers: FSWatcher[] = []
let timer: NodeJS.Timeout | null = null

/** Tell the renderer when a project's files change (build, render, chat edits) so the editor reloads. */
function watchProject(win: () => BrowserWindow | null, name: string): void {
  watchers.forEach((w) => w.close())
  watchers = []
  const root = getRoot()
  if (!root) return
  const ping = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      const w = win()
      if (w && !w.isDestroyed()) w.webContents.send('project:changed', name)
    }, 350)
  }
  for (const rel of [`hyperframes/${name}`, `output/${name}`, `input/${name}`, `input/${name}/voice`]) {
    const dir = join(root, rel)
    if (existsSync(dir)) watchers.push(watch(dir, ping))
  }
}

export async function appInfo(): Promise<AppInfo> {
  return { root: getRoot(), claudeAvailable: await hasClaude() }
}

/** Folders the renderer may reveal in Finder (renders, reviews, project folders). */
const revealable = (rel: string): string => {
  if (!/^(output|hyperframes)\//.test(rel) || rel.split('/').some((p) => p.startsWith('.'))) throw new Error(`Can't reveal ${rel}`)
  return inside(need(), rel)
}

const THEMES: ThemeSource[] = ['system', 'light', 'dark']

/**
 * Register every IPC handler ONCE. Handlers act on the current main window (macOS keeps the app alive after the
 * window closes; clicking the dock icon makes a new window — registering again would throw and crash).
 * Every value from the renderer is checked here: project names, run kinds, paths.
 */
export function registerIpc(win: () => BrowserWindow | null): void {
  const must = (): BrowserWindow => {
    const w = win()
    if (!w || w.isDestroyed()) throw new Error('No window')
    return w
  }
  ipcMain.on('theme:initial', (e) => (e.returnValue = themeState())) // sync, read by the preload before first paint
  ipcMain.handle('theme:get', () => themeState())
  ipcMain.handle('theme:set', (_e, source: ThemeSource) => {
    if (!THEMES.includes(source)) throw new Error(`Bad theme: ${String(source)}`)
    setTheme(source)
    nativeTheme.themeSource = getTheme()
    return themeState()
  })
  // macOS appearance changed (or themeSource did): keep the window background in step and tell the UI
  nativeTheme.on('updated', () => {
    const w = win()
    if (!w || w.isDestroyed()) return
    w.setBackgroundColor(windowBackground())
    w.webContents.send('theme:changed', themeState())
  })

  ipcMain.handle('fps:get', () => getFps())
  ipcMain.handle('fps:set', (_e, fps: Fps) => setFps(fps))
  ipcMain.handle('voicefx:get', () => getVoiceFx(need()))
  ipcMain.handle('voicefx:set', (_e, fx: VoiceFx) => setVoiceFx(need(), fx))
  // the reel's voice engine (script.json "voice.engine"): ElevenLabs or the free voice
  ipcMain.handle('voice:get', (_e, p: string) => getVoiceInfo(need(), projectName(p)))
  ipcMain.handle('voice:set', (_e, p: string, c: { engine: VoiceEngine; freeVoice?: string }) => setVoiceChoice(need(), projectName(p), c))

  // Usage bars: ElevenLabs credits + Claude plan limits. Only numbers cross IPC — never the ElevenLabs key.
  ipcMain.handle('usage:get', () => getUsage())
  ipcMain.handle('usage:refresh', async (_e, which: 'eleven' | 'claude'): Promise<Usage> => {
    if (which === 'eleven') return refreshEleven(need())
    if (which === 'claude') return pingClaude()
    throw new Error(`Bad usage: ${String(which)}`)
  })
  onUsage((u) => {
    const w = win()
    if (w && !w.isDestroyed()) w.webContents.send('usage:changed', u)
  })

  ipcMain.handle('app:info', () => appInfo())
  ipcMain.handle('app:chooseRoot', async () => {
    const w = must()
    const r = await dialog.showOpenDialog(w, {
      title: 'Choose your vfx folder',
      message: 'Pick the vfx folder (the one with hyperframes/, scripts/ and input/)',
      properties: ['openDirectory']
    })
    if (!r.canceled && r.filePaths[0] && !setRoot(r.filePaths[0])) {
      await dialog.showMessageBox(w, { type: 'warning', message: 'That folder has no hyperframes/ and scripts/ — pick the vfx folder.' })
    }
    return appInfo()
  })
  ipcMain.handle('projects:list', () => listProjects(need()))
  // Clean up (docs/cleanup.md): every topic's folder in output/, then delete only the ones Joe confirmed
  ipcMain.handle('cleanup:scan', () => scanCleanup(need()))
  ipcMain.handle('cleanup:run', (_e, folders: unknown) => {
    if (!Array.isArray(folders) || folders.some((f) => typeof f !== 'string')) throw new Error('Bad clean up list')
    return runCleanup(need(), folders as string[])
  })
  // Delete reel: measure one reel's folders, then delete them all once Joe confirms (re-scanned in deleteReel)
  ipcMain.handle('reel:scanDelete', (_e, name: string) => scanReel(need(), projectName(name)))
  ipcMain.handle('reel:delete', (_e, name: string) => deleteReel(need(), projectName(name)))
  ipcMain.handle('projects:create', () => createProject(need()))
  // New long-form: a title + 3 or more reels (YouTube shows chapters only from 3) in order; new-longform.sh checks each one has a finished render
  ipcMain.handle('projects:createLongform', (_e, title: unknown, reels: unknown) => {
    if (typeof title !== 'string' || !/[a-z0-9]/i.test(title) || title.length > 80) throw new Error('Give the long-form a title')
    if (!Array.isArray(reels) || reels.length < 3) throw new Error('Pick at least 3 reels')
    return createLongform(need(), title.trim(), reels.map(projectName))
  })
  ipcMain.handle('projects:get', (_e, name: string) => getProject(need(), projectName(name)))
  ipcMain.handle('projects:originality', (_e, name: string) => checkOriginality(need(), projectName(name)))
  ipcMain.handle('projects:watch', (_e, name: string) => watchProject(win, projectName(name)))
  ipcMain.handle('projects:setReaction', (_e, name: string, line: number, react: string) => {
    if (!Number.isInteger(line) || line < 0 || typeof react !== 'string' || !/^[\w -]{1,60}$/.test(react)) throw new Error('Bad reaction')
    return setLineReaction(need(), projectName(name), line, react)
  })
  ipcMain.handle('media:list', (_e, project?: string) => mediaLibrary(need(), project == null ? undefined : projectName(project)))
  ipcMain.handle('media:import', (_e, project: string, files: string[]) => {
    if (!Array.isArray(files) || !files.every((f) => typeof f === 'string')) throw new Error('Bad file list')
    return importFiles(need(), projectName(project), files)
  })
  ipcMain.handle('overrides:get', (_e, project: string) => readOverrides(need(), projectName(project)))
  ipcMain.handle('overrides:set', (_e, project: string, o: Overrides) => writeOverrides(need(), projectName(project), o))
  ipcMain.handle('run:start', (_e, kind: RunKind, project: string) => {
    if (!RUN_KINDS.includes(kind)) throw new Error(`Bad run: ${String(kind)}`)
    return startRun(must(), need(), kind, projectName(project))
  })
  ipcMain.handle('run:stop', (_e, runId: string) => stopRun(String(runId)))
  ipcMain.handle('chat:send', (_e, message: string, project: string | null, fresh: boolean) =>
    sendChat(must(), need(), String(message), project == null ? null : projectName(project), !!fresh)
  )
  ipcMain.handle('chat:stop', () => stopChat())
  ipcMain.handle('shell:reveal', (_e, rel: string) => shell.showItemInFolder(revealable(String(rel))))
}
