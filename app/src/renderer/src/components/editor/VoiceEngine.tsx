import { useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronDown, ChevronUp, Mic, Play, RefreshCw, Square } from 'lucide-react'
import { FEATURED_FREE_VOICES, FREE_VOICE_GROUPS, FREE_VOICES } from '../../../../shared/types'
import type { VoiceChoice, VoiceInfo } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { vfxUrlOf } from '@/lib/vfx'

// Who speaks the reel: ElevenLabs (default, credits) or the free voice (Kokoro on the Mac, Parakeet times the captions).
// Saved in the reel's script.json "voice.engine" — see docs/free-voice.md.

export const freeName = (id: string): string => FREE_VOICES.find((v) => v.id === id)?.name ?? id
/** "Voice — ElevenLabs" / "Voice — free (Michael)" */
export const voiceLabel = (c: VoiceChoice): string => (c.engine === 'free' ? `free (${freeName(c.freeVoice)})` : 'ElevenLabs')
/** ElevenLabs charges about one credit per character; a take of a 40 s reel is ~650 */
export const credits = (chars: number): number => Math.max(10, Math.round((chars || 650) / 10) * 10)
const isKept = (info: VoiceInfo | null, c: VoiceChoice): boolean =>
  !!info?.kept.includes(c.engine === 'free' ? `free:${c.freeVoice}` : 'elevenlabs')

/** One short sample per free voice (scripts/free-voice-samples.sh, made at 1.08×) — plays even before the free voice
 * is installed, sped to the reel's own voice speed so it sounds like the take will. */
const SAMPLE_SPEED = 1.08
const sampleUrl = (id: string): string => vfxUrlOf(`input/general/voice/free-samples/${id}.mp3`)

/** Plays one sample at a time; stops when the picker closes. → [id playing or null, toggle(id)] */
function useSample(speed = SAMPLE_SPEED): [string | null, (id: string) => void] {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  useEffect(() => () => audio.current?.pause(), [])
  const toggle = (id: string): void => {
    audio.current?.pause()
    if (playing === id) return setPlaying(null)
    const a = new Audio(sampleUrl(id))
    a.playbackRate = Math.min(2, Math.max(0.5, speed / SAMPLE_SPEED)) // keeps the pitch (preservesPitch is on)
    a.onended = a.onerror = () => setPlaying((p) => (p === id ? null : p))
    audio.current = a
    setPlaying(id)
    a.play().catch(() => setPlaying((p) => (p === id ? null : p)))
  }
  return [playing, toggle]
}

type FreeVoice = (typeof FREE_VOICES)[number]

/** One free voice: pick it (radio) + ▶ hear its sample */
function VoiceTile({ v, picked, playing, onPick, onHear }: { v: FreeVoice; picked: boolean; playing: boolean; onPick: () => void; onHear: () => void }): JSX.Element {
  return (
    <div className="relative">
      <button
        role="radio"
        aria-checked={picked}
        onClick={onPick}
        className={cn(
          'h-8 w-full truncate rounded-lg border border-input bg-background pl-2 pr-8 text-left text-xs font-medium transition-colors hover:border-primary/60',
          picked && 'border-primary bg-primary/10 ring-1 ring-primary'
        )}
      >
        {v.name}
      </button>
      <button
        aria-label={playing ? `Stop ${v.name}` : `Hear ${v.name}`}
        title={playing ? 'Stop' : `Hear ${v.name}`}
        onClick={onHear}
        className={cn(
          'absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-surface-2 text-muted-foreground transition-colors hover:bg-primary hover:text-primary-foreground',
          playing && 'bg-primary text-primary-foreground'
        )}
      >
        {playing ? <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" /> : <Play className="ml-px h-3 w-3 fill-current" aria-hidden="true" />}
      </button>
    </div>
  )
}

/** Engine segmented control + one line on what it costs + the free voices — used in the new-reel composer and the title bar. */
export function VoicePicker({
  value,
  onChange,
  info,
  onChangeVoice
}: {
  value: VoiceChoice
  onChange: (c: VoiceChoice) => void
  info: VoiceInfo | null
  /** compact (new-reel chat box): the free voice is one line, and "Change voice" opens the title-bar voice popover */
  onChangeVoice?: () => void
}): JSX.Element {
  const free = value.engine === 'free'
  const [playing, toggle] = useSample(info?.speed)
  // the 6 featured voices first (plus the picked one if it's another); "More voices" opens all 28, by group
  const [more, setMore] = useState(false)
  const featured = FREE_VOICES.filter((v) => (FEATURED_FREE_VOICES as readonly string[]).includes(v.id) || v.id === value.freeVoice)
  const tile = (v: FreeVoice): JSX.Element => (
    <VoiceTile
      key={v.id}
      v={v}
      picked={value.freeVoice === v.id}
      playing={playing === v.id}
      onPick={() => onChange({ ...value, freeVoice: v.id })}
      onHear={() => toggle(v.id)}
    />
  )
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (more) list.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [more])
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2.5">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          Voice
        </span>
        <div role="radiogroup" aria-label="Voice engine" className="grid flex-1 grid-cols-2 rounded-lg bg-surface-2 p-0.5">
          {(['elevenlabs', 'free'] as const).map((e) => (
            <button
              key={e}
              role="radio"
              aria-checked={value.engine === e}
              onClick={() => onChange({ ...value, engine: e })}
              className={cn(
                'h-7 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
                value.engine === e && 'bg-background text-foreground shadow-sm'
              )}
            >
              {e === 'free' ? 'Free voice' : 'ElevenLabs'}
            </button>
          ))}
        </div>
      </div>
      {free && onChangeVoice ? (
        <p className="flex items-center gap-x-1 whitespace-nowrap text-[11.5px] leading-snug text-muted-foreground">
          <b className="shrink-0 font-semibold text-foreground">{freeName(value.freeVoice)}</b>
          <button
            aria-label={playing === value.freeVoice ? `Stop ${freeName(value.freeVoice)}` : `Hear ${freeName(value.freeVoice)}`}
            title={playing === value.freeVoice ? 'Stop' : 'Hear this voice'}
            onClick={() => toggle(value.freeVoice)}
            className={cn(
              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted-foreground transition-colors hover:bg-primary hover:text-primary-foreground',
              playing === value.freeVoice && 'bg-primary text-primary-foreground'
            )}
          >
            {playing === value.freeVoice ? (
              <Square className="h-2 w-2 fill-current" aria-hidden="true" />
            ) : (
              <Play className="ml-px h-2.5 w-2.5 fill-current" aria-hidden="true" />
            )}
          </button>
          <span className="min-w-0 truncate">
            · <b className="font-semibold text-emerald-700 dark:text-emerald-400">no credits</b> · on your Mac ·
          </span>
          <button onClick={onChangeVoice} className="shrink-0 font-medium text-primary hover:underline">
            Change voice
          </button>
        </p>
      ) : free ? (
        <>
          <p className="text-[11.5px] leading-snug text-muted-foreground">
            Runs on your Mac · <b className="font-semibold text-emerald-700 dark:text-emerald-400">no credits</b> · captions timed by Parakeet · ▶ to hear a voice
            {info && !info.installed && <> · installs once (~700 MB)</>}
          </p>
          {more ? (
            <div ref={list} role="radiogroup" aria-label="Free voice" className="-mr-1 flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
              {FREE_VOICE_GROUPS.map((g) => (
                <div key={g} role="group" aria-label={g}>
                  <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</div>
                  <div className="grid grid-cols-3 gap-1.5">{FREE_VOICES.filter((v) => v.group === g).map(tile)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div role="radiogroup" aria-label="Free voice" className="grid grid-cols-3 gap-1.5">
              {featured.map(tile)}
            </div>
          )}
          <button
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
            className="flex items-center gap-1 self-start rounded-md px-1 text-[11.5px] font-medium text-primary hover:underline"
          >
            {more ? (
              <>
                Fewer voices <ChevronUp className="h-3 w-3" aria-hidden="true" />
              </>
            ) : (
              <>
                More voices · {FREE_VOICES.length - featured.length} <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </>
            )}
          </button>
        </>
      ) : (
        <p className="text-[11.5px] leading-snug text-muted-foreground">
          {info?.elevenName ?? 'Liam'} · most natural · about <b className="font-semibold text-foreground">{credits(info?.chars ?? 0)} credits</b> per take
        </p>
      )}
    </div>
  )
}

/** What pressing "Use …" will cost, in one sentence. */
function costLine(info: VoiceInfo | null, c: VoiceChoice, hasVoice: boolean): string {
  if (!hasVoice) return 'Saved for this reel — the first take uses it.'
  if (isKept(info, c)) return 'This reel already has that take with the same words — it comes back now, no credits.'
  if (c.engine === 'free') {
    const install = info && !info.installed ? 'Installs the free voice once (~700 MB, a few minutes), then makes' : 'Makes'
    return `${install} a new take with ${freeName(c.freeVoice)} now — free, under a minute on your Mac. Your ElevenLabs take is kept, so switching back costs nothing.`
  }
  return `Makes a new ElevenLabs take — about ${credits(info?.chars ?? 0)} credits (the bar beside Zoom shows what is left).`
}

/** What "Regenerate voice" / "Make voice" will do and cost, in one sentence. */
function regenLine(info: VoiceInfo | null, c: VoiceChoice, hasVoice: boolean): string {
  const who = c.engine === 'free' ? freeName(c.freeVoice) : info?.elevenName ?? 'ElevenLabs'
  const cost =
    c.engine === 'free'
      ? `free, under a minute on your Mac${info && !info.installed ? ' (installs the free voice first, ~700 MB)' : ''}`
      : `about ${credits(info?.chars ?? 0)} ElevenLabs credits (the bar beside Zoom shows what is left)`
  return hasVoice
    ? `Regenerate makes a fresh take with ${who} — ${cost}. The reel is rebuilt to the new timings.`
    : `This reel has no voice yet. Make voice records it with ${who} — ${cost}.`
}

/** Title bar: "ElevenLabs ▾" / "Free · Michael ▾" → a popover to switch the open reel's voice, with the cost shown first,
 * and to regenerate (or make a missing) take of the current voice. */
export function VoiceEngineSwitch({
  info,
  hasVoice,
  disabled,
  onUse,
  onRegenerate,
  canVoice = false,
  openSignal = 0
}: {
  info: VoiceInfo | null
  hasVoice: boolean
  disabled?: boolean
  onUse: (c: VoiceChoice) => void
  /** a new take of the current voice (or the first one when the reel has none) */
  onRegenerate?: () => void
  /** the reel has a script to voice (not a draft) */
  canVoice?: boolean
  /** bump it to open the popover from elsewhere (the chat box's "Change voice") */
  openSignal?: number
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const current: VoiceChoice = { engine: info?.engine ?? 'elevenlabs', freeVoice: info?.freeVoice ?? 'am_michael' }
  const [pick, setPick] = useState<VoiceChoice>(current)
  const currentRef = useRef(current)
  currentRef.current = current
  useEffect(() => {
    if (!openSignal) return
    setPick(currentRef.current)
    setOpen(true)
  }, [openSignal])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  const same = pick.engine === current.engine && (pick.engine === 'elevenlabs' || pick.freeVoice === current.freeVoice)
  const needsInstall = hasVoice && pick.engine === 'free' && !!info && !info.installed
  return (
    <div ref={box} className="no-drag relative">
      <button
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Voice engine: ${voiceLabel(current)}`}
        title={disabled ? 'Wait for the current run to finish' : 'Who speaks this reel'}
        disabled={disabled || !info}
        onClick={() => {
          setPick(current)
          setOpen((o) => !o)
        }}
        className="relative flex h-8 items-center gap-1.5 rounded-lg border border-input bg-surface-2 px-2.5 text-xs font-medium hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <AudioLines className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        <span className="whitespace-nowrap">{current.engine === 'free' ? `Free · ${freeName(current.freeVoice)}` : 'ElevenLabs'}</span>
        <ChevronDown className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
        {canVoice && !hasVoice && (
          <span title="No voice yet — open to make it" className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Voice for this reel" className="absolute right-0 top-10 z-50 flex w-[340px] flex-col gap-3 rounded-xl border border-input bg-popover p-3 shadow-2xl">
          <div className="text-sm font-semibold">Voice for this reel</div>
          <VoicePicker value={pick} onChange={setPick} info={info} />
          <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-[11.5px] leading-snug text-muted-foreground">
            {!same ? costLine(info, pick, hasVoice) : canVoice && onRegenerate ? regenLine(info, current, hasVoice) : 'This is the voice the reel uses now.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            {same && canVoice && onRegenerate ? (
              <Button
                size="sm"
                onClick={() => {
                  setOpen(false)
                  onRegenerate()
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {hasVoice ? 'Regenerate voice' : 'Make voice'}
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={same}
                onClick={() => {
                  setOpen(false)
                  onUse(pick)
                }}
              >
                {needsInstall ? 'Install & use' : `Use ${pick.engine === 'free' ? freeName(pick.freeVoice) : 'ElevenLabs'}`}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
