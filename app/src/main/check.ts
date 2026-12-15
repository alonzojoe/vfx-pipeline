import { app, BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { registerIpc } from './ipc'
import { handleVfxProtocol, registerVfxScheme } from './services/protocol'
import { getRoot } from './services/settings'

// Title bar layout checker: `npm run check:titlebar` (docs/app-layout.md).
// Opens the real title bar (renderer #check-titlebar, src/renderer/src/check/TitleBarCheck.tsx) in a hidden window,
// shows every case at every width, prints what's wrong and saves a screenshot of each to out/check/.
// Exit code 1 when anything is wrong.

// 1100 = the window's minWidth (src/main/index.ts) — the narrowest the app can get
const WIDTHS = [1100, 1180, 1280, 1366, 1440, 1600, 1920]
const HEIGHT = 120
const OUT = join(__dirname, '../check')

registerVfxScheme()

type Page = { cases: string[] }

app.whenReady().then(async () => {
  handleVfxProtocol(getRoot)
  const win = new BrowserWindow({
    width: WIDTHS[0],
    height: HEIGHT,
    show: false,
    // offscreen: any width, even wider than the screen, and screenshots without showing a window
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, offscreen: true }
  })
  registerIpc(() => win)
  await win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'check-titlebar' })
  const { cases } = (await win.webContents.executeJavaScript('({ cases: window.vfxCheck.cases })')) as Page
  mkdirSync(OUT, { recursive: true })
  let failed = 0
  for (const name of cases) {
    for (const w of WIDTHS) {
      win.setContentSize(w, HEIGHT)
      await new Promise((r) => setTimeout(r, 60))
      await win.webContents.executeJavaScript(`window.vfxCheck.show(${JSON.stringify(name)})`)
      const got = (await win.webContents.executeJavaScript('window.innerWidth')) as number
      const bad = (await win.webContents.executeJavaScript('window.vfxCheck.measure()')) as string[]
      if (got !== w) bad.unshift(`window is ${got}px wide, wanted ${w}px`)
      const png = (await win.webContents.capturePage()).toPNG()
      writeFileSync(join(OUT, `titlebar-${name}-${w}.png`), png)
      if (bad.length) failed++
      console.log(`${bad.length ? '✗' : '✓'} ${name.padEnd(6)} ${String(w).padStart(4)}px${bad.map((b) => `\n    - ${b}`).join('')}`)
    }
  }
  const total = cases.length * WIDTHS.length
  console.log(`\n${failed ? `✗ ${failed} of ${total} layouts have problems` : `✓ all ${total} layouts fit`} — screenshots in ${OUT}`)
  app.exit(failed ? 1 : 0)
})
