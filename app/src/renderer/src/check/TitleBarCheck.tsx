import { useState } from 'react'
import type { Fps, ProjectSummary, VoiceInfo } from '../../../shared/types'
import { TooltipProvider } from '@/components/ui/tooltip'
import { TitleBar } from '@/components/editor/TitleBar'
import { ReelBar, type Stages } from '@/components/editor/ReelBar'

// Title bar + reel bar layout checker (docs/app-layout.md). `npm run check:titlebar` opens this page in a hidden window
// (src/main/check.ts), shows each case at each window width and asks measure() what's wrong.

const reel = (name: string, draft = false): ProjectSummary => ({ name, title: name, hasVoice: !draft, hasBuild: !draft, hasFinal: false, draft, longform: false, updatedAt: 0 })
const voice = (freeVoice: VoiceInfo['freeVoice'] | null): VoiceInfo => ({
  engine: freeVoice ? 'free' : 'elevenlabs',
  freeVoice: freeVoice ?? 'am_michael',
  installed: true,
  kept: [],
  elevenName: 'Liam',
  chars: 650,
  speed: 1.08
})

type Case = { project: ProjectSummary | null; voice: VoiceInfo | null; busy: string | null }
const CASES: Record<string, Case> = {
  short: { project: reel('money-terms'), voice: voice(null), busy: null },
  long: { project: reel('hurricane-typhoon-tornado-cyclone'), voice: voice('bf_isabella'), busy: null },
  // worst case: longest name + NEW pill + longest voice + "Exporting…"
  huge: { project: reel('apartment-condo-house-townhouse-vs-avalanche-landslide-glacier-iceberg', true), voice: voice('bf_isabella'), busy: 'render' },
  none: { project: null, voice: null, busy: null }
}
const STAGES: Stages = { script: 'done', voice: 'done', build: 'doing', render: 'todo' }

type Box = { el: Element; name: string; r: DOMRect }
const visible = (el: Element): boolean => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}
const nameOf = (el: Element): string =>
  el.getAttribute('aria-label') || el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 40) || el.tagName.toLowerCase()

/** Every problem the title bar and the reel bar under it have at the current window width (empty = good). */
export function measure(): string[] {
  const header = document.querySelector('header')
  const reelBar = document.querySelector('[data-reel-bar]')
  if (!header) return ['no title bar on the page']
  if (!reelBar) return ['no reel bar on the page']
  const bad = [...measureBar(header, 'title bar', true).map((b) => `title bar: ${b}`), ...measureBar(reelBar, 'reel bar', false).map((b) => `reel bar: ${b}`)]
  // the reel bar always shows all four steps and Export (its controls never hide)
  for (const step of ['Script', 'Voice', 'Build', 'Render']) {
    const el = [...reelBar.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label')?.startsWith(`${step}:`))
    if (!el || !visible(el)) bad.push(`reel bar: step "${step}" is missing`)
  }
  if (![...reelBar.querySelectorAll('button')].some((b) => /Export/.test(b.textContent ?? '') && visible(b))) bad.push('reel bar: "Export" is missing')
  return bad
}

/** One bar: overflow, cut-off, overlapping and spilling controls; the title bar also checks New reel and the name. */
function measureBar(header: Element, what: string, title: boolean): string[] {
  const h = header.getBoundingClientRect()
  const bad: string[] = []
  if (header.scrollWidth > header.clientWidth + 1) bad.push(`${what} overflows by ${header.scrollWidth - header.clientWidth}px`)

  // every control fully inside the bar, clear of the macOS traffic lights (they end at x≈76)
  const controls: Box[] = [...header.querySelectorAll('button, [role="radiogroup"]')]
    .filter(visible)
    .map((el) => ({ el, name: nameOf(el), r: el.getBoundingClientRect() }))
  for (const c of controls) {
    if (c.r.right > h.right + 0.5) bad.push(`"${c.name}" is cut off on the right by ${Math.ceil(c.r.right - h.right)}px`)
    if (title && c.r.left < 80) bad.push(`"${c.name}" sits under the window buttons (x=${Math.round(c.r.left)})`)
  }

  // no two controls overlap (a control inside another, like a radio in its group, is fine)
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const [a, b] = [controls[i], controls[j]]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (x > 0.5 && y > 0.5) bad.push(`"${a.name}" overlaps "${b.name}" by ${Math.ceil(x)}px`)
    }
  }

  // nothing spills out of its control and no label is clipped (labels hide on narrow windows instead);
  // badges (position: absolute) may stick out
  for (const c of controls) {
    const st = getComputedStyle(c.el)
    const left = c.r.left + parseFloat(st.borderLeftWidth)
    const right = c.r.right - parseFloat(st.borderRightWidth)
    const spill = [...c.el.children]
      .filter((k) => getComputedStyle(k).position !== 'absolute' && visible(k))
      .some((k) => k.getBoundingClientRect().right > right + 0.5 || k.getBoundingClientRect().left < left - 0.5)
    if (spill) bad.push(`"${c.name}" is too narrow for what's inside it`)
  }
  if (!title) return bad
  const newReel = header.querySelector('[data-new-reel]')
  if (!newReel || !visible(newReel)) bad.push('"New reel" is missing')

  // a long reel name ends in "…" with the full name on hover, and never shrinks to nothing
  const name = header.querySelector('[data-reel-name]')
  if (name && visible(name)) {
    const st = getComputedStyle(name)
    const btn = name.closest('button')
    if (name.scrollWidth > name.clientWidth + 1) {
      if (st.textOverflow !== 'ellipsis') bad.push('long reel name is clipped without "…"')
      if (btn?.getAttribute('title') !== name.textContent) bad.push('long reel name has no full-name tooltip')
      if (name.clientWidth < 64) bad.push(`reel name squeezed to ${Math.round(name.clientWidth)}px`)
    }
  }
  return bad
}

type Check = { cases: string[]; show: (name: string) => Promise<void>; measure: () => string[] }
declare global {
  interface Window {
    vfxCheck?: Check
  }
}

export function TitleBarCheck(): JSX.Element {
  const [name, setName] = useState('short')
  const [fps, setFps] = useState<Fps>(30)
  window.vfxCheck = {
    cases: Object.keys(CASES),
    // two frames: React commits, then the browser lays out
    show: (n) => new Promise((done) => (setName(n), requestAnimationFrame(() => requestAnimationFrame(() => done())))),
    measure
  }
  const c = CASES[name]
  return (
    <TooltipProvider>
      <TitleBar
        project={c.project}
        projects={c.project ? [c.project] : []}
        busy={c.busy}
        onProject={() => {}}
        onReelDeleted={() => {}}
        onCleanedUp={() => {}}
        onRefresh={() => {}}
        onNew={() => {}}
        onLongformCreated={() => {}}
      />
      <ReelBar
        project={c.project}
        stages={STAGES}
        busy={c.busy}
        onReview={() => {}}
        onExport={() => {}}
        fps={fps}
        onFps={setFps}
        voiceFx="warm"
        onVoiceFx={() => {}}
        voice={c.voice}
        onVoiceEngine={() => {}}
        voiceOpen={0}
        onRegenerateVoice={() => {}}
        canVoice={!!c.project}
      />
    </TooltipProvider>
  )
}
