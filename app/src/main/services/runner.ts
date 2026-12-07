import type { BrowserWindow } from 'electron'
import type { ChildProcess } from 'node:child_process'
import type { RunEvent, RunKind } from '../../shared/types'
import { loginShell, q } from './shell'
import { logTopicPick } from './projects'
import { getFps } from './settings'
import { notifyRunEnd } from './notify'

const COMMANDS: Record<RunKind, (p: string) => string> = {
  // FPS = the export frame rate chosen next to Export (render.sh passes it to HyperFrames)
  make: (p) => `FPS=${getFps()} ./hyperframes/${q(p)}/make.sh`, // voice (if missing/changed) → build → render
  // ElevenLabs only when the spoken words or the voice changed (scripts/voice-needed.mjs); a card, colour, sticker or
  // sound change just rebuilds — older reels' make.sh copies re-voiced on every run and spent credits
  voice: (p) =>
    `if node scripts/voice-needed.mjs ${q(p)}; then ./hyperframes/${q(p)}/make.sh --no-render; ` +
    `else node scripts/voice-fx.mjs ${q(p)} && node hyperframes/${q(p)}/build.mjs; fi`,
  build: (p) => `node hyperframes/${q(p)}/build.mjs`,
  // re-process the kept raw take with the chosen voice preset (free, no ElevenLabs), then rebuild
  enhance: (p) => `node scripts/voice-fx.mjs ${q(p)} && node hyperframes/${q(p)}/build.mjs`,
  render: (p) => `FPS=${getFps()} ./scripts/render.sh ${q(p)} hf`,
  review: (p) => `./scripts/review.sh ${q(p)}`
}

/** Every run the window may start — taken from COMMANDS, so a new kind can't be forgotten in the IPC check. */
export const RUN_KINDS = Object.keys(COMMANDS) as RunKind[]

const runs = new Map<string, ChildProcess>()
let n = 0

/** Run one of the pipeline scripts in the vfx folder and stream its output to the window. */
export function startRun(win: BrowserWindow, root: string, kind: RunKind, project: string): string {
  if (!/^[\w.-]+$/.test(project)) throw new Error(`Bad project name: ${project}`)
  const runId = `${kind}-${++n}`
  const command = COMMANDS[kind](project)
  const send = (e: RunEvent): void => {
    if (!win.isDestroyed()) win.webContents.send('run:event', e)
  }
  send({ runId, type: 'start', kind, project, command })
  const child = loginShell(command, { cwd: root })
  runs.set(runId, child)
  let log = ''
  const out = (b: Buffer): void => {
    log += b.toString()
    send({ runId, type: 'log', text: b.toString() })
  }
  child.stdout?.on('data', out)
  child.stderr?.on('data', out)
  child.on('error', (e) => send({ runId, type: 'log', text: `\n${e.message}\n` }))
  child.on('exit', (code) => {
    runs.delete(runId)
    if (code === 0 && (kind === 'build' || kind === 'voice' || kind === 'make')) logTopicPick(root, project, log)
    send({ runId, type: 'exit', code })
    notifyRunEnd(win, root, kind, project, code)
  })
  return runId
}

export function stopRun(runId: string): void {
  runs.get(runId)?.kill('SIGTERM')
}
