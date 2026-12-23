import type { BrowserWindow } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import type { ChatEvent } from '../../shared/types'
import { loginShell, q, stopShell } from './shell'
import { noteClaudeLine } from './usageStore'

// same rule as projects.ts and voice-needed.mjs: a script.json makes it a reel, even next to a longform.json
const isLongform = (root: string, project: string): boolean =>
  !existsSync(join(root, 'hyperframes', project, 'script.json')) && existsSync(join(root, 'hyperframes', project, 'longform.json'))

/** A reel made with "+ New reel" has a script.json with no lines yet. */
function isDraft(root: string, project: string): boolean {
  try {
    return !JSON.parse(readFileSync(join(root, 'hyperframes', project, 'script.json'), 'utf8')).lines?.length
  } catch {
    return false
  }
}

/** What Claude Code does with a pasted script in a new reel (spec 0003). The app makes the voice afterwards. */
const newReelPrompt = (p: string, content: string): string => `[vfx Studio — NEW REEL. The draft project is hyperframes/${p}: the app just created it with build.mjs, make.sh and a script.json that has the voice + sound settings but no lines.]
Joe pasted the content below. Do this in order, without asking questions:
1. Pick a short kebab-case name from the topic (2–4 words, e.g. revenue-vs-profit) and FIRST run: ./scripts/rename-project.sh ${p} <name>
   Use the exact name it prints ("renamed ${p} → <name>") from then on.
2. Work out the two comparisons from what Joe pasted — EVERY reel is exactly 2 comparisons (BRAND.md §2 "Quick comparisons. Easy explanations."):
   - a full script → keep his words verbatim (only split into lines, fix spelling); add a real example per comparison and the Joe line only if missing;
   - two pairs ("celsius vs fahrenheit, km vs miles") → use them, in that order;
   - one pair → keep it and add a second, closely related pair;
   - one topic or a field ("space", "cooking") → pick two pairs people really mix up in it.
   Read TOPICS.md first: never repeat a topic or pair that is logged there (pick another and say so).
3. Write hyperframes/<name>/script.json (the draft already has the voice, timing and sound settings — keep the "voice" block exactly as it is (its "engine"/"freeVoice" is Joe's pick: ElevenLabs or the free voice); hyperframes/celsius-fahrenheit-km-miles/script.json shows the full format; .claude/agents/script-writer.md has the rules). Per comparison, in this order: "This is X." (show left, point-up-left) → "This is Y." (show right, point-up-right) → the question (question:true, pause): either "What's the difference?" or "How are they different?" — mix them up: switch between the two from comparison to comparison and from reel to reel, with no rule about which goes with which topic; never "Which is which?" or any other wording → one short line about X (focus left) → one short line about Y (focus right) → one real example with numbers. Then one line in Joe's own voice with a {"recap":{"term":"Joe's tip","means":…}} tile — YouTube only pays for content with "the creator's original, authentic insights or perspective": if Joe's paste has a line starting "My take:" (or his own opinion / story), use it verbatim; otherwise write a memory trick or an honest opinion (never an invented personal story) and mark that line "joeDraft": true so the app asks Joe to say it in his own words, then the CTA line {"text":"auto","cta":true} — the app picks "follow" or "like" (never "save"), alternating with the previous reel; if Joe's script ends with its own CTA, keep it only if it asks to follow or like, otherwise replace it with the auto line. That closing CTA line plays the matching mini chip by itself (Follow = Joe's avatar + handle, the + turns into a check; Like = an orange Like button). When Joe asks for a like or follow CTA in the middle (or names a spot), add one short spoken line there, at most 6 words (e.g. "Quick like if this helps!" / "Follow for more like this!"), with "ctaChip": "like" or "follow" — usually at the topic switch, right after the first comparison's example, never inside a comparison. To change the closing chip without new words, set "ctaType" on the CTA line; "ctaChip": false turns it off. Never add a mid-video CTA unless Joe asks. ~25–40s, short spoken lines written like Joe talks — contractions, a "!" on the surprising example, "…" before a reveal, a question mark that really asks (the voice reads punctuation as emotion and timing: a comma is a small breath ~0.2 s, "…" a longer beat ~0.4 s, a "?" inside a line a short stop; "!" and "?" get their energy from the words and the pace (the voice is never pitch-shifted) — place breaths where Joe would breathe, at most one "…" per line, "!" only where he'd really be excited, about 3 per reel; no ALL CAPS). Write it the way Joe would say it out loud: one idea per line (5–14 words), "you" and contractions, a spoken opener on some lines ("So…", "Here's the thing:", "Wait —", never the same twice in a row), numbers and units as said ("74 miles an hour", not "74 mph"), no "/", "&", "e.g.", "vs." or parentheses in spoken lines (the card shows the short form), a title, pauses only after the questions, at the topic switch and before the CTA.
   YouTube's repetitive-content rules (no "minimal variation across videos", no "highly similar storyline template", no "templated storylines … with minimal educational value", no "impression of mass production") — read the last 5 rows of TOPICS.md and change, vs the previous reel: the opener (straight into "This is X.", or one hook line before it with pair "intro" and no cards: a question, a surprising number, "most people get this wrong" — never the same style or wording as last time), card colours, stickers, and the uisfx style / earshot families in "sfx" (library sounds only).
4. Put the 4 cards in script.json "cards" — plain data cards, no names on them: Joe's name belongs only on a hand-made mock UI of something personal (a bank card, account, invoice, receipt, pay stub) when the topic is about one, so don't spend time on names or mock UIs for general topics.
   Card fields: label, big symbol/value, sub line, colour, 1–3 facts; reveal the facts on the spoken words with pop/pulse actions. Every fact and number must be correct and match what the voice says — double-check them. Education only, never advice.
5. Add the TOPICS.md row for <name> (today's date, topic, format, hook, voice) with \`bg: auto · cta: auto\` in the Background column — the app fills both in after it builds.
6. Run: node scripts/originality.mjs <name> — it checks those YouTube rules against every earlier reel. Fix every ✗ line in script.json (new topic, reworded lines, a different hook, a real example, Joe's line) and run it again until it passes; mention any ! warnings in your last two lines. Export is blocked while a ✗ remains.
Write and change files only with your Edit/Write tools — never through node/python/shell scripts. The only commands you may run are the rename script, the originality check (and ls).
Do NOT build, generate the voice or render: right after you finish, the app builds the preview, then makes the voice with the engine Joe picked (ElevenLabs or the free voice). Do not commit. Finish with two short lines: what you built and anything Joe should check.

Joe's content:
${content}`

/**
 * Commands the chat may run without a prompt (headless Claude Code can't ask). Passed on the command line because
 * .claude/settings.json allow rules are ignored until the folder has been trusted in an interactive session.
 */
const ALLOWED = [
  'Bash(./scripts/rename-project.sh:*)',
  'Bash(./scripts/review.sh:*)',
  'Bash(npx hyperframes:*)',
  'Bash(ls:*)',
  'Bash(node scripts/originality.mjs:*)',
  'Bash(git status:*)',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git add:*)',
  'Bash(git commit:*)'
]
/** Never, whatever the prompt says: the ElevenLabs key, pushing, the PR script. */
const DENIED = ['Read(./.env)', 'Read(**/.env)', 'Read(**/.env.*)', 'Edit(**/.env)', 'Edit(**/.env.*)', 'Write(**/.env)', 'Bash(git push:*)', 'Bash(./scripts/pr.sh:*)']

/** The parts of Claude Code's `--output-format stream-json` lines that the app reads. */
type StreamPart =
  | { type: 'text'; text?: string }
  | { type: 'tool_use'; name: string; input?: Record<string, unknown> }
  | { type: 'tool_result'; content?: string | { text?: string }[] }
type StreamMessage = {
  type: 'system' | 'assistant' | 'user' | 'result' | 'rate_limit_event'
  session_id?: string
  message?: { content?: StreamPart[] }
  is_error?: boolean
  result?: string
  subtype?: string
  total_cost_usd?: number
}

let child: ChildProcess | null = null
let sessionId: string | null = null
let n = 0

const brief = (input: Record<string, unknown> = {}): string => {
  const v = input.file_path ?? input.command ?? input.pattern ?? input.path ?? input.url ?? input.description
  return typeof v === 'string' ? v.split('\n')[0].slice(0, 140) : JSON.stringify(input).slice(0, 140)
}

/**
 * Chat = Claude Code running headless in the vfx folder (`claude -p … --output-format stream-json`), so it reads
 * CLAUDE.md, BRAND.md, .claude/rules, agents and skills and edits the project like it does in the terminal.
 * Uses Joe's own Claude Code login — no API key in the app. Follow-ups resume the same session.
 */
export function sendChat(win: BrowserWindow, root: string, message: string, project: string | null, fresh: boolean): string {
  stopChat()
  if (fresh) sessionId = null
  const id = `chat-${++n}`
  const send = (e: ChatEvent): void => {
    if (!win.isDestroyed()) win.webContents.send('chat:event', e)
  }
  const prompt = !project
    ? message
    : isDraft(root, project)
      ? newReelPrompt(project, message)
      : isLongform(root, project)
        ? `[vfx Studio — open long-form: ${project} (hyperframes/${project}/longform.json; docs/long-form.md). Joe is asking for a revision. Change longform.json with your Edit/Write tools only — never the chapters' reels. Don't build, voice or render: when you finish, the app rebuilds by itself and voices the new lines only if their words changed (the free voice is free). Don't commit.]\n\n${message}`
        : `[vfx Studio — open project: ${project} (hyperframes/${project}). Joe is asking for a revision. Change script.json / build.mjs / overrides.json with your Edit/Write tools only. A like/follow CTA in the middle = a short line (≤ 6 words) with "ctaChip": "like" | "follow"; the closing CTA line shows its chip automatically. If Joe gives his own take or story, put it verbatim in the Joe's tip line and delete its \"joeDraft\" flag. After changing the script, run node scripts/originality.mjs ${project} and fix any ✗ (YouTube's repetitive-content rules). Don't build, voice or render: when you finish, the app rebuilds by itself and makes a new voice take only if the spoken words changed — say so in one line if your change alters the words (with ElevenLabs it costs voice credits; the free voice is free). Keep script.json \"voice\" as it is unless Joe asks to switch the voice (\"engine\": \"elevenlabs\" | \"free\", \"freeVoice\": a Kokoro English voice id — am_*/bm_* US/UK men, af_*/bf_* US/UK women, e.g. am_michael, af_bella, bm_george). Don't commit.]\n\n${message}`
  const args = [
    'claude -p',
    q(prompt),
    '--output-format stream-json --verbose',
    '--permission-mode acceptEdits',
    `--allowedTools ${ALLOWED.map(q).join(' ')}`,
    `--disallowedTools ${DENIED.map(q).join(' ')}`,
    sessionId ? `--resume ${q(sessionId)}` : ''
  ].join(' ')
  const proc = loginShell(args, { cwd: root })
  child = proc
  let buf = ''
  let errText = ''
  proc.stdout?.on('data', (s: string) => {
    buf += s
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line) continue
      let m: StreamMessage
      try {
        m = JSON.parse(line) as StreamMessage
      } catch {
        continue
      }
      if (m.session_id) sessionId = m.session_id
      noteClaudeLine(m) // plan limits → the Claude usage bar
      if (m.type === 'assistant') {
        for (const part of m.message?.content ?? []) {
          if (part.type === 'text' && part.text?.trim()) send({ id, type: 'text', text: part.text })
          if (part.type === 'tool_use') send({ id, type: 'tool', name: part.name, detail: brief(part.input) })
        }
      } else if (m.type === 'user') {
        // tool output: follow a new reel's auto-rename
        for (const part of m.message?.content ?? []) {
          if (part.type !== 'tool_result') continue
          const text = typeof part.content === 'string' ? part.content : (part.content ?? []).map((c) => c.text ?? '').join('')
          const r = /renamed ([\w.-]+) → ([\w.-]+)/.exec(text)
          if (r) send({ id, type: 'renamed', from: r[1], to: r[2] })
        }
      } else if (m.type === 'result') {
        if (m.is_error) send({ id, type: 'error', text: String(m.result ?? m.subtype ?? 'Claude Code stopped') })
        send({ id, type: 'done', ok: !m.is_error, cost: m.total_cost_usd })
      }
    }
  })
  proc.stderr?.on('data', (s: string) => (errText += s))
  proc.on('exit', (code) => {
    if (child === proc) child = null
    if (code && code !== 0 && code !== 143) {
      send({ id, type: 'error', text: errText.trim().slice(-800) || `claude exited with code ${code}` })
      send({ id, type: 'done', ok: false })
    }
  })
  return id
}

export function stopChat(): void {
  if (child) stopShell(child)
  child = null
}
