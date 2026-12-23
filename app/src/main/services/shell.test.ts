// Run: npx tsx src/main/services/shell.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { loginShell, stopShell } from './shell'

async function main(): Promise<void> {
  // "→" is three bytes: sent in two chunks, it must still arrive whole (the chat reads "renamed a → b")
  const p = loginShell(`printf 'renamed a \\342'; sleep 0.2; printf '\\206\\222 b'`)
  let out = ''
  p.stdout?.on('data', (s: string) => (out += s))
  await once(p, 'close')
  assert.ok(out.endsWith('renamed a → b'), out)

  // Stop reaches the command the shell is running, not just the shell
  const run = loginShell('sleep 30 & echo $!; wait; echo after')
  const [pid] = (await once(run.stdout!, 'data')) as [string]
  stopShell(run)
  await once(run, 'close') // closes only when nothing holds its output any more
  // a killed child whose shell died first is reaped by launchd a moment later: until then kill(pid, 0) still finds it
  const alive = (): boolean => { try { process.kill(Number(pid), 0); return true } catch { return false } }
  for (let i = 0; i < 40 && alive(); i++) await new Promise((r) => setTimeout(r, 25))
  assert.ok(!alive(), 'still running after Stop')

  console.log('shell ✓')
}
void main()
