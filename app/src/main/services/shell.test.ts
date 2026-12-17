// Run: npx tsx src/main/services/shell.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { loginShell } from './shell'

async function main(): Promise<void> {
  // "→" is three bytes: sent in two chunks, it must still arrive whole (the chat reads "renamed a → b")
  const p = loginShell(`printf 'renamed a \\342'; sleep 0.2; printf '\\206\\222 b'`)
  let out = ''
  p.stdout?.on('data', (s: string) => (out += s))
  await once(p, 'close')
  assert.ok(out.endsWith('renamed a → b'), out)

  console.log('shell ✓')
}
void main()
