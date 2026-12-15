import { memo, useEffect, useRef, useState } from 'react'
import { ChevronDown, ClipboardCheck, Download, Folder, Plus, Trash2 } from 'lucide-react'
import type { CleanupPlan, Fps, ProjectSummary, ReelDeletePlan, VoiceChoice, VoiceFx, VoiceInfo } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ThemeSwitch } from './ThemeSwitch'
import { FpsSwitch } from './FpsSwitch'
import { VoiceFxSwitch } from './VoiceFxSwitch'
import { VoiceEngineSwitch } from './VoiceEngine'
import { DeleteDialog } from './DeleteDialog'
import { formatBytes } from '@/lib/bytes'

export type StageState = 'done' | 'doing' | 'todo'
export type Stages = { script: StageState; voice: StageState; build: StageState; render: StageState }

type Props = {
  project: ProjectSummary | null
  projects: ProjectSummary[]
  stages: Stages
  busy?: string | null
  onProject: (name: string) => void
  /** a reel was deleted: reload the list (the app opens another reel) */
  onReelDeleted: () => void
  /** Clean up deleted output folders: reload the list (no more FINAL dots) and the open reel (no rendered video) */
  onCleanedUp: () => void
  /** the reel picker opened: re-read every reel's state (renders and clean-ups done outside the app show up) */
  onRefresh: () => void
  onNew: () => void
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

function Stage({ label, state }: { label: string; state: StageState }): JSX.Element {
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 rounded-full px-1.5 py-0.5 min-[1600px]:px-2',
        state === 'done' && 'bg-emerald-500/15 text-foreground',
        state === 'doing' && 'bg-primary/15 text-foreground',
        state === 'todo' && 'text-muted-foreground'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          state === 'done' ? 'bg-emerald-400' : state === 'doing' ? 'animate-pulse bg-primary' : 'bg-zinc-600'
        )}
      />
      {label}
    </span>
  )
}

/** what each of a reel's folders holds, for the delete confirmation */
const WHAT: Record<string, string> = { hyperframes: 'script, cards, build', input: 'voice, media', output: 'video, review frames', remotion: 'Remotion edit' }

const metaOf = (p: ProjectSummary): string => (p.draft ? 'draft — paste a script' : p.hasFinal ? 'FINAL rendered' : p.hasVoice ? 'voice ready' : 'no voice yet')

/** Reel picker: every reel in hyperframes/, with "+ New reel" on top and Clean up (docs/cleanup.md) under the list. */
function ReelPicker({ project, projects, busy, onProject, onNew, onReelDeleted, onCleanedUp, onRefresh }: Pick<Props, 'project' | 'projects' | 'busy' | 'onProject' | 'onNew' | 'onReelDeleted' | 'onCleanedUp' | 'onRefresh'>): JSX.Element {
  const [open, setOpen] = useState(false)
  // what Clean up would free right now: measured each time the picker opens
  const [cleanup, setCleanup] = useState<CleanupPlan | null>(null)
  const [confirm, setConfirm] = useState<CleanupPlan | null>(null)
  // Delete reel: the open reel's folders, measured when its trash button is pressed
  const [doomed, setDoomed] = useState<ReelDeletePlan | null>(null)
  const askDelete = (): void => {
    if (!project) return
    window.api
      .scanDeleteReel(project.name)
      .then((p) => p && setDoomed(p))
      .catch(() => {})
  }
  useEffect(() => {
    if (!open) return
    onRefresh()
    let live = true
    window.api
      .scanCleanup()
      .then((p) => live && setCleanup(p))
      .catch(() => live && setCleanup(null))
    return () => {
      live = false
    }
  }, [open, onRefresh])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div ref={box} className="no-drag relative flex items-center gap-1">
      <button
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={project?.name}
        className="grid h-8 grid-flow-col grid-cols-[auto_minmax(72px,max-content)] items-center gap-2 rounded-lg text-left border border-input bg-surface-2 px-2.5 text-sm hover:bg-surface-3"
      >
        <Folder className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        {/* a long name gives way first, down to 72px: it ends in "…" (full name on hover) so the buttons on the right
            always fit. Grid, not flex: the button's own minimum is then icon + 72px + NEW + chevron, never less. */}
        <span data-reel-name className="max-w-[220px] truncate">{project?.name ?? 'No reel'}</span>
        {project?.draft && <span className="shrink-0 rounded-full bg-primary/15 px-2 text-[11px] font-semibold text-primary">NEW</span>}
        <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
      </button>
      <button
        aria-label={project ? `Delete the reel ${project.name}` : 'Delete this reel'}
        title={busy ? 'Wait for the current run to finish' : 'Delete this reel (script, voice, video)'}
        disabled={!project || !!busy}
        onClick={askDelete}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-input bg-surface-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div role="listbox" aria-label="Reels" className="absolute left-0 top-10 z-50 w-[320px] rounded-xl border border-input bg-popover p-1.5 shadow-2xl">
          <button
            onClick={() => {
              setOpen(false)
              onNew()
            }}
            className="flex w-full items-center gap-2.5 rounded-lg bg-primary/10 p-2.5 text-left text-sm font-semibold text-primary hover:bg-primary/20"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-white">
              <Plus className="h-4 w-4" />
            </span>
            New reel
          </button>
          <div className="px-2.5 pb-1 pt-2.5 text-xs text-muted-foreground">Your reels</div>
          <div className="max-h-[320px] overflow-auto">
            {projects.map((p) => (
              <button
                key={p.name}
                role="option"
                aria-selected={p.name === project?.name}
                onClick={() => {
                  setOpen(false)
                  onProject(p.name)
                }}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-accent', p.name === project?.name && 'bg-accent')}
              >
                <span className={cn('h-2 w-2 shrink-0 rounded-full', p.hasFinal ? 'bg-emerald-400' : p.draft ? 'bg-primary' : 'bg-zinc-500')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{metaOf(p)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-1 border-t border-border pt-1.5">
            <button
              disabled={!!busy || !cleanup}
              title={busy ? 'Wait for the current run to finish' : 'Delete every topic’s output folder (videos + review frames)'}
              onClick={() => {
                if (!cleanup) return
                setOpen(false)
                setConfirm(cleanup)
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="flex-1">Clean up</span>
              <span className="text-xs tabular-nums text-muted-foreground">{cleanup ? (cleanup.bytes ? formatBytes(cleanup.bytes) : 'nothing to free') : 'measuring…'}</span>
            </button>
          </div>
        </div>
      )}
      {confirm && (
        <DeleteDialog
          title="Clean up all topic folders?"
          intro={`Deletes the output folder of ${confirm.reels.length} ${confirm.reels.length === 1 ? 'topic' : 'topics'} — each video and its review frames. Scripts, cards and voices stay, so you can export again.`}
          rows={confirm.reels.map((r) => ({ key: r.name, label: r.name, sub: 'output/ — video + review frames', bytes: r.bytes }))}
          bytes={confirm.bytes}
          run={() => window.api.runCleanup(confirm.reels.flatMap((r) => r.folders.map((f) => f.path)))}
          done={(r) => `Deleted ${r.removed} topic ${r.removed === 1 ? 'folder' : 'folders'}. Scripts and voices are untouched — export again any time.`}
          onClose={(r) => {
            setConfirm(null)
            setCleanup(null)
            if (r?.removed) onCleanedUp()
          }}
        />
      )}
      {doomed && (
        <DeleteDialog
          title={`Delete “${doomed.name}”?`}
          intro="Deletes the whole reel — script and cards, voice and media, and its video. It disappears from your reels."
          rows={doomed.parts.map((p) => ({ key: p.path, label: p.path + '/', sub: WHAT[p.path.split('/')[0]], bytes: p.bytes }))}
          bytes={doomed.bytes}
          run={() => window.api.deleteReel(doomed.name)}
          done={() => `${doomed.name} is gone.`}
          onClose={(r) => {
            setDoomed(null)
            if (r?.reels) onReelDeleted()
          }}
        />
      )}
    </div>
  )
}

export const TitleBar = memo(function TitleBar({ project, projects, stages, busy, onProject, onReelDeleted, onCleanedUp, onRefresh, onNew, onReview, onExport, fps, onFps, voiceFx, onVoiceFx, voice, onVoiceEngine, voiceOpen, onRegenerateVoice, canVoice }: Props): JSX.Element {
  const ready = !!project && !project.draft
  const exportLabel = busy === 'render' ? 'Exporting…' : 'Export'
  // Responsive (docs/app-layout.md, checked by `npm run check:titlebar` from 1100px — the window's minWidth — up):
  // < 1280px: logo without "vfx Studio", Review and Export as icon buttons; < 1600px: tighter gaps and stage pills;
  // ≥ 1400px: the Script · Voice · Build · Render stages. A long reel name ends in "…" before anything else moves.
  return (
    <header className="titlebar-drag flex h-[52px] shrink-0 items-center gap-2 border-b bg-titlebar pl-[84px] pr-3 min-[1600px]:gap-3">
      <div className="flex shrink-0 items-center gap-2" title="vfx Studio">
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md bg-primary">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
            <polygon points="7 4 20 12 7 20" />
          </svg>
        </span>
        <span className="hidden whitespace-nowrap font-semibold tracking-tight min-[1280px]:inline">vfx Studio</span>
      </div>

      <ReelPicker project={project} projects={projects} busy={busy} onProject={onProject} onNew={onNew} onReelDeleted={onReelDeleted} onCleanedUp={onCleanedUp} onRefresh={onRefresh} />

      <div className="min-w-0 flex-1" />

      <div className="hidden shrink-0 items-center gap-1 text-xs min-[1400px]:flex min-[1600px]:gap-1.5" aria-label="Pipeline">
        <Stage label="Script" state={stages.script} />
        <Stage label="Voice" state={stages.voice} />
        <Stage label="Build" state={stages.build} />
        <Stage label="Render" state={stages.render} />
      </div>

      {/* the controls never shrink: when space runs out, the reel name gives way (and labels hide, below) */}
      <div className="flex shrink-0 items-center gap-2 min-[1600px]:gap-3">
        <ThemeSwitch />
        <div className="flex items-center gap-1.5" aria-label="Voice">
          <VoiceEngineSwitch info={voice} hasVoice={!!project?.hasVoice} disabled={!!busy || !project} onUse={onVoiceEngine} openSignal={voiceOpen} onRegenerate={onRegenerateVoice} canVoice={canVoice} />
          <VoiceFxSwitch value={voiceFx} onChange={onVoiceFx} disabled={!!busy} />
        </div>

        <Button variant="outline" className="no-drag px-2.5 min-[1280px]:px-3" aria-label="Review" title="Review the reel" onClick={onReview} disabled={!ready || !!busy}>
          <ClipboardCheck />
          <span className="hidden min-[1280px]:inline">Review</span>
        </Button>
        <FpsSwitch fps={fps} onFps={onFps} disabled={busy === 'render' || busy === 'make'} />
        <Button variant="outline" className="no-drag px-2.5 min-[1280px]:px-3" aria-label={exportLabel} title={exportLabel} onClick={onExport} disabled={!ready || !!busy}>
          <Download />
          <span className="hidden min-[1280px]:inline">{exportLabel}</span>
        </Button>
        <Button data-new-reel className="no-drag font-semibold" onClick={onNew} disabled={!!busy}>
          <Plus />
          New reel
        </Button>
      </div>
    </header>
  )
})
