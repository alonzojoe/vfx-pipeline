import type { BrowserWindow } from 'electron'
import type { ChildProcess } from 'node:child_process'
import type { RunEvent, RunKind } from '../../shared/types'
import { loginShell, q, stopShell } from './shell'
import { logTopicPick } from './projects'
import { getFps } from './settings'
import { notifyRunEnd } from './notify'

const COMMANDS: Record<RunKind, (p: string) => string> = {
  // FPS = the export frame rate chosen next to Export (render.sh passes it to HyperFrames)
  make: (p) => `FPS=${getFps()} ./hyperframes/${q(p)}/make.sh`, // voice (if missing/changed) → build → render
  // a new take only when the spoken words, engine or voice changed (scripts/voice-take.mjs, ElevenLabs or the free
  // voice — script.json "voice.engine"); earlier takes come back from input/<p>/voice/takes for free. A card, colour,
  // sticker or sound change just rebuilds. Runs the scripts directly, so older reels' make.sh copies get engines too.
  voice: (p) => `node scripts/voice-take.mjs ${q(p)} && node scripts/voice-fx.mjs ${q(p)} && node hyperframes/${q(p)}/build.mjs`,
  build: (p) => `node hyperframes/${q(p)}/build.mjs`,
  // re-process the kept raw take with the chosen voice preset (free, no ElevenLabs), then rebuild
  enhance: (p) => `node scripts/voice-fx.mjs ${q(p)} && node hyperframes/${q(p)}/build.mjs`,
  render: (p) => `FPS=${getFps()} ./scripts/render.sh ${q(p)} hf`,
  review: (p) => `./scripts/review.sh ${q(p)}`,
  // one-time install of the free voice (Kokoro + Parakeet, ~700 MB) — the project only names the reel it was asked from
  'setup-voice': () => 'bash scripts/setup-free-voice.sh',
  // Regenerate voice: always a new take with the reel's engine (ElevenLabs = credits), then enhancer + synced build
  revoice: (p) => `node scripts/voice-take.mjs ${q(p)} --force && node scripts/voice-fx.mjs ${q(p)} && node hyperframes/${q(p)}/build.mjs`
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
  const out = (text: string): void => {
    log += text
    send({ runId, type: 'log', text })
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
  const child = runs.get(runId)
  if (child) stopShell(child)
}
