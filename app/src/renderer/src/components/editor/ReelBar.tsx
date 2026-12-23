import { memo } from 'react'
import { Check, ClipboardCheck, Download } from 'lucide-react'
import type { Fps, ProjectSummary, VoiceChoice, VoiceFx, VoiceInfo } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { FpsSwitch } from './FpsSwitch'
import { VoiceFxSwitch } from './VoiceFxSwitch'
import { VoiceEngineSwitch } from './VoiceEngine'

export type StageState = 'done' | 'doing' | 'todo'
export type Stages = { script: StageState; voice: StageState; build: StageState; render: StageState }

type Props = {
  project: ProjectSummary | null
  stages: Stages
  busy?: string | null
  onReview: () => void
  onExport: () => void
  fps: Fps
  onFps: (f: Fps) => void
  /** voice enhancer preset (Warm by default) */
  voiceFx: VoiceFx
  onVoiceFx: (fx: VoiceFx) => void
  /** who speaks the open reel: ElevenLabs (default) or the free voice */
  voice: VoiceInfo | null
  onVoiceEngine: (c: VoiceChoice) => void
  /** bumped by the chat box's "Change voice" to open the voice popover */
  voiceOpen: number
  /** Regenerate voice (or Make voice when the reel has none) */
  onRegenerateVoice: () => void
  /** the open reel has a script to voice (not a draft) */
  canVoice: boolean
}

const LABEL: Record<StageState, string> = { done: 'done', doing: 'working', todo: 'not yet' }

/** One step: a dot (✓ when done, pulsing while it runs) and its name. */
function Step({ label, state }: { label: string; state: StageState }): JSX.Element {
  return (
    <span className={cn('flex items-center gap-1.5', state === 'todo' ? 'text-muted-foreground' : 'text-foreground')} aria-label={`${label}: ${LABEL[state]}`}>
      <span
        className={cn(
          'flex h-3.5 w-3.5 items-center justify-center rounded-full',
          state === 'done' && 'bg-emerald-500',
          state === 'doing' && 'animate-pulse bg-primary',
          state === 'todo' && 'border border-zinc-400'
        )}
      >
        {state === 'done' && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3.5} aria-hidden="true" />}
      </span>
      {label}
    </span>
  )
}

const Line = (): JSX.Element => <span className="h-px w-3 bg-zinc-400" aria-hidden="true" />

/**
 * The reel bar, right under the title bar (header B, docs/app-layout.md): everything about the OPEN reel.
 * Left: Script · Voice · Build · Render. Right: who speaks it, Warm · Clear · Raw, 30/60, Review, Export.
 * App-wide things (reel picker, New reel, theme) stay in the title bar above.
 */
export const ReelBar = memo(function ReelBar({ project, stages, busy, onReview, onExport, fps, onFps, voiceFx, onVoiceFx, voice, onVoiceEngine, voiceOpen, onRegenerateVoice, canVoice }: Props): JSX.Element {
  const ready = !!project && !project.draft
  const exportLabel = busy === 'render' ? 'Exporting…' : 'Export'
  return (
    <div role="toolbar" aria-label="Reel" data-reel-bar className="flex h-11 shrink-0 items-center gap-2.5 border-b bg-background px-4">
      <div className="flex shrink-0 items-center gap-1.5 text-xs" aria-label="Pipeline">
        <Step label="Script" state={stages.script} />
        <Line />
        <Step label="Voice" state={stages.voice} />
        <Line />
        <Step label="Build" state={stages.build} />
        <Line />
        <Step label="Render" state={stages.render} />
      </div>

      <div className="min-w-0 flex-1" />

      <div className="flex shrink-0 items-center gap-2" aria-label="Voice">
        {/* a long-form's voice is set in its longform.json (the free voice by default) — no picker here */}
        {!project?.longform && <VoiceEngineSwitch info={voice} hasVoice={!!project?.hasVoice} disabled={!!busy || !project} onUse={onVoiceEngine} openSignal={voiceOpen} onRegenerate={onRegenerateVoice} canVoice={canVoice} />}
        <VoiceFxSwitch value={voiceFx} onChange={onVoiceFx} disabled={!!busy} />
      </div>
      <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
      <FpsSwitch fps={fps} onFps={onFps} disabled={busy === 'render' || busy === 'make'} />
      <Button variant="outline" className="shrink-0" title="Review the reel" onClick={onReview} disabled={!ready || !!busy}>
        <ClipboardCheck />
        Review
      </Button>
      <Button variant="outline" className="shrink-0" title="Export the reel" onClick={onExport} disabled={!ready || !!busy}>
        <Download />
        {exportLabel}
      </Button>
    </div>
  )
})
