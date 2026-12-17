// Run: npx tsx src/main/services/previewBridge.test.ts  (self-check, no test framework needed)
import assert from 'node:assert/strict'
import { previewHtml } from './previewBridge'

const out = previewHtml('<body><audio id="voice-1" src="a.mp3"></audio><audio id="sfx-1-pop" src="b.mp3"></audio><video id="v"></video></body>')

// every sound is left alone (the app plays it), other media still loads
assert.equal(out.match(/<audio preload="none" /g)?.length, 2)
assert.ok(out.includes('<video id="v">'))
// the bridge goes in once, right before </body>
assert.equal(out.match(/<script>/g)?.length, 1)
assert.ok(out.includes('vfx:ready') && out.endsWith('</script></body>'))

console.log('previewBridge ✓')
