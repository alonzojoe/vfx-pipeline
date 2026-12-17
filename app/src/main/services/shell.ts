import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'

/**
 * Run a command through the user's login shell so a Finder-launched app still sees Homebrew/nvm PATHs
 * (node, npx, ffmpeg, claude). Args are single-quoted for the shell.
 */
export const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

export function loginShell(cmd: string, opts: SpawnOptions = {}): ChildProcess {
  const sh = process.env.SHELL || '/bin/zsh'
  const child = spawn(sh, ['-l', '-c', cmd], { ...opts, detached: true, env: { ...process.env, FORCE_COLOR: '0', ...opts.env } })
  // decode as a stream: a → or … split over two chunks stays whole
  child.stdout?.setEncoding('utf8')
  child.stderr?.setEncoding('utf8')
  return child
}

/** Stop a command and everything it started (it leads its own process group); the shell alone would leave them running. */
export function stopShell(child: ChildProcess): void {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {
    // already gone
  }
}

let claude: Promise<boolean> | null = null
/** Is the Claude Code CLI installed? Checked once per launch; every caller shares the same check. */
export const hasClaude = (): Promise<boolean> =>
  (claude ??= new Promise((res) => {
    const p = loginShell('command -v claude >/dev/null 2>&1')
    p.on('exit', (code) => res(code === 0))
    p.on('error', () => res(false))
  }))
