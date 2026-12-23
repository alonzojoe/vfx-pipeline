import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ProjectDetail, ProjectSummary } from '../../shared/types'
import { inside, vfxUrl } from './paths'
import { parseComposition } from './timeline'
import { loginShell, q } from './shell'

type Script = { title?: string; lines?: { text: string; react?: string; cta?: boolean }[]; [k: string]: unknown }

const readJson = <T>(p: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T
  } catch {
    return fallback
  }
}

const longformOf = (source: string): boolean => source.endsWith('longform.json')
const mtime = (p: string): number => (existsSync(p) ? statSync(p).mtimeMs : 0)

const finalOf = (root: string, name: string): string | null => {
  const dir = join(root, 'output', name)
  if (!existsSync(dir)) return null
  const mp4 = readdirSync(dir).filter((f) => f.endsWith('.mp4'))
  // render.sh names it <name>-final_edit.mp4 or <name>-final-edit.mp4 (random); older reels have <name>-FINAL.mp4
  const finals = [`${name}-final_edit.mp4`, `${name}-final-edit.mp4`, `${name}-FINAL.mp4`]
  const pick = mp4.find((f) => finals.includes(f)) ?? mp4[0]
  return pick ? `output/${name}/${pick}` : null
}

/** A reel's source is script.json; a long-form's (several finished reels in one 16:9 video) is longform.json. */
const sourceOf = (dir: string): string | null => ['script.json', 'longform.json'].map((f) => join(dir, f)).find((f) => existsSync(f)) ?? null

export function listProjects(root: string): ProjectSummary[] {
  const hf = join(root, 'hyperframes')
  return readdirSync(hf, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && sourceOf(join(hf, d.name)))
    .map((d) => summary(root, d.name))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

function summary(root: string, name: string): ProjectSummary {
  const dir = inside(root, `hyperframes/${name}`)
  const source = sourceOf(dir) ?? join(dir, 'script.json')
  const longform = longformOf(source)
  const script = readJson<Script>(source, {})
  const final = finalOf(root, name)
  return {
    name,
    title: script.title ?? name,
    hasVoice: existsSync(join(root, 'input', name, 'voice', 'script.mp3')),
    hasBuild: existsSync(join(dir, 'index.html')),
    // only a finished render counts (render.sh's names) — the same rule new-longform.sh uses for its chapters
    hasFinal: !!final && [`${name}-final_edit.mp4`, `${name}-final-edit.mp4`, `${name}-FINAL.mp4`].some((f) => final.endsWith(`/${f}`)),
    draft: !longform && !script.lines?.length,
    longform,
    updatedAt: mtime(source)
  }
}

/** cta type logged for this project in TOPICS.md ("… · cta: like |") */
function ctaOf(root: string, name: string): string | null {
  try {
    const row = readFileSync(join(root, 'TOPICS.md'), 'utf8')
      .split('\n')
      .find((r) => r.includes(`| ${name} |`))
    return row?.match(/cta:\s*(\w+)/)?.[1] ?? null
  } catch {
    return null
  }
}

export function getProject(root: string, name: string): ProjectDetail {
  const dir = inside(root, `hyperframes/${name}`)
  const index = join(dir, 'index.html')
  const html = existsSync(index) ? readFileSync(index, 'utf8') : ''
  const parsed = parseComposition(html)
  // composition paths are relative to hyperframes/<p>/ (assets → input/<p>, general → input/general)
  const toRoot = (src: string): string =>
    src.startsWith('assets/') ? `input/${name}/${src.slice(7)}` : src.startsWith('general/') ? `input/${src}` : `hyperframes/${name}/${src}`
  for (const c of parsed.clips) {
    if (!c.src) continue
    c.src = toRoot(c.src)
    c.srcAt = mtime(join(root, c.src))
  }
  const source = sourceOf(dir) ?? join(dir, 'script.json')
  const script = readJson<Script>(source, {})
  const final = finalOf(root, name)
  const voice = `input/${name}/voice/script.mp3`
  const builtAt = html ? statSync(index).mtimeMs : 0
  const inputs = [source, join(dir, 'overrides.json'), join(root, voice), join(root, `input/${name}/voice/script.words.json`)]
  const voiceMissing = existsSync(join(root, voice)) && !parsed.clips.some((c) => c.track === 'voice')
  return {
    ...summary(root, name),
    duration: parsed.duration,
    width: parsed.width,
    height: parsed.height,
    background: parsed.background,
    cta: ctaOf(root, name),
    clips: parsed.clips,
    compositionUrl: vfxUrl(`hyperframes/${name}/index.html`),
    builtAt,
    stale: !!html && (voiceMissing || Math.max(...inputs.map(mtime)) > builtAt + 1000),
    finalUrl: final ? vfxUrl(final) : null,
    lines: (longformOf(source) ? [] : (script.lines ?? [])).map((l) => ({ text: l.text, react: l.react }))
  }
}

/** Change the reaction sticker of one script line (script.json is the source of truth). */
export function setLineReaction(root: string, name: string, line: number, react: string): void {
  const file = inside(root, `hyperframes/${name}/script.json`)
  const script = JSON.parse(readFileSync(file, "utf8")) as Script
  if (!script.lines?.[line]) throw new Error(`No line ${line + 1} in ${name}`)
  script.lines[line].react = react
  writeFileSync(file, JSON.stringify(script, null, 2) + '\n')
}

/**
 * "+ New reel": create and open a draft reel named new-reel (new-reel-2, … if taken), ready for dropped files and a
 * pasted script. build.mjs + make.sh come from hyperframes/_template (the current two-comparison builder, so a new reel
 * never inherits an older reel's hand-made cards), and so do the voice/sfx settings (_template/script.json). Claude renames
 * it from the topic and writes the lines + cards (scripts/rename-project.sh).
 */
export function createProject(root: string, base = 'new-reel'): string {
  let name = base
  for (let n = 2; ['hyperframes', 'input', 'output'].some((d) => existsSync(join(root, d, name))); n++) name = `${base}-${n}`
  const tpl = listProjects(root).find((p) => !p.draft && existsSync(join(root, 'hyperframes', p.name, 'build.mjs')))
  const dir = join(root, 'hyperframes', name)
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(root, 'input', name, 'media'), { recursive: true })
  mkdirSync(join(root, 'output', name), { recursive: true })
  symlinkSync(`../../input/${name}`, join(dir, 'assets'))
  symlinkSync('../../input/general', join(dir, 'general'))
  symlinkSync('../vendor', join(dir, 'vendor'))
  for (const f of ['meta.json', 'hyperframes.json']) {
    const t = join(root, 'hyperframes', '_template', f)
    if (existsSync(t)) writeFileSync(join(dir, f), readFileSync(t, 'utf8').replace(/__PROJECT__/g, name))
  }
  let script: Script = { title: 'New reel', lines: [] }
  for (const f of ['build.mjs', 'make.sh']) {
    const t = join(root, 'hyperframes', '_template', f)
    const src = existsSync(t) ? t : tpl ? join(root, 'hyperframes', tpl.name, f) : null
    if (src && existsSync(src)) copyFileSync(src, join(dir, f))
  }
  // voice (Brian S), timing and a library-only sound mix from the template; else the newest reel's settings
  const settings = [join(root, 'hyperframes', '_template', 'script.json'), tpl && join(root, 'hyperframes', tpl.name, 'script.json')].find(
    (f): f is string => !!f && existsSync(f)
  )
  if (settings) script = { ...readJson<Script>(settings, {}), title: 'New reel', background: 'auto', pairs: {}, cards: {}, lines: [] }
  writeFileSync(join(dir, 'script.json'), JSON.stringify(script, null, 2) + '\n')
  return name
}

/**
 * "New long-form": scripts/new-longform.sh "<title>" <reel> <reel>… makes hyperframes/<name>/ from finished reels (in
 * order). Resolves with the new project's name; rejects with the script's own message (no render yet, name taken…).
 */
export function createLongform(root: string, title: string, reels: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = loginShell(`./scripts/new-longform.sh ${[title, ...reels].map(q).join(' ')}`, { cwd: root })
    let out = ''
    p.stdout?.on('data', (s: string) => (out += s))
    p.stderr?.on('data', (s: string) => (out += s))
    p.on('error', (e) => reject(e))
    p.on('close', (code) => {
      const name = /✓ hyperframes\/([\w-]+)/.exec(out)?.[1]
      if (code === 0 && name) resolve(name)
      else reject(new Error(out.trim().split('\n').pop() || `new-longform.sh failed (${code})`))
    })
  })
}

/** After a build: put the background + CTA the build picked into the reel's TOPICS.md row (new reels log "auto"). */
export function logTopicPick(root: string, name: string, buildLog: string): void {
  const m = /bg:\s*([^\s]+)\s+cta:\s*(\w+)/.exec(buildLog)
  const file = join(root, 'TOPICS.md')
  if (!m || !existsSync(file)) return
  const lines = readFileSync(file, 'utf8').split('\n')
  const i = lines.findIndex((l) => l.includes(`| ${name} |`) && /bg:\s*auto|cta:\s*auto/.test(l))
  if (i < 0) return
  lines[i] = lines[i].replace(/bg:\s*auto/, `bg: ${m[1]}`).replace(/cta:\s*auto/, `cta: ${m[2]}`)
  writeFileSync(file, lines.join('\n'))
}
