// Run: npx tsx src/renderer/src/lib/bytes.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { formatBytes } from './bytes'

assert.equal(formatBytes(0), '0 KB')
assert.equal(formatBytes(-5), '0 KB')
assert.equal(formatBytes(200), '1 KB') // never "0 KB" for something real
assert.equal(formatBytes(4500), '4 KB')
assert.equal(formatBytes(1.7 * 1024 * 1024), '1.7 MB')
assert.equal(formatBytes(44 * 1024 * 1024), '44 MB')
assert.equal(formatBytes(2.25 * 1024 ** 3), '2.3 GB')
console.log('bytes ✓')
