import { memo, useEffect, useRef, useState } from 'react'
import { ChevronDown, Film, Folder, Plus, Trash2 } from 'lucide-react'
import type { CleanupPlan, ProjectSummary, ReelDeletePlan } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ThemeSwitch } from './ThemeSwitch'
import { DeleteDialog } from './DeleteDialog'
import { NewLongformDialog } from './NewLongformDialog'
import { formatBytes } from '@/lib/bytes'

type Props = {
  project: ProjectSummary | null
  projects: ProjectSummary[]
  busy?: string | null
  onProject: (name: string) => void
  /** a reel was deleted: reload the list (the app opens another reel) */
  onReelDeleted: () => void
  /** Clean up deleted output folders: reload the list (no more FINAL dots) and the open reel (no rendered video) */
  onCleanedUp: () => void
  /** the reel picker opened: re-read every reel's state (renders and clean-ups done outside the app show up) */
  onRefresh: () => void
  onNew: () => void
  /** "New long-form" made one from finished reels: open it */
  onLongformCreated: (name: string) => void
}

/** what each of a reel's folders holds, for the delete confirmation */
const WHAT: Record<string, string> = { hyperframes: 'script, cards, build', input: 'voice, media', output: 'video, review frames', remotion: 'Remotion edit' }

const stateOf = (p: ProjectSummary): string => (p.draft ? 'draft — paste a script' : p.hasFinal ? 'FINAL rendered' : p.hasVoice ? 'voice ready' : 'no voice yet')
const metaOf = (p: ProjectSummary): string => (p.longform ? `long-form · ${stateOf(p)}` : stateOf(p))

/** Reel picker: every reel in hyperframes/, with "+ New reel" on top, and Clean up and Delete reel (docs/cleanup.md)
 * under the list. */
function ReelPicker({ project, projects, busy, onProject, onNew, onReelDeleted, onCleanedUp, onRefresh }: Pick<Props, 'project' | 'projects' | 'busy' | 'onProject' | 'onNew' | 'onReelDeleted' | 'onCleanedUp' | 'onRefresh'>): JSX.Element {
  const [open, setOpen] = useState(false)
  // what Clean up would free right now: measured each time the picker opens
  const [cleanup, setCleanup] = useState<CleanupPlan | null>(null)
  const [confirm, setConfirm] = useState<CleanupPlan | null>(null)
  // Delete reel: the open reel's folders, measured when "Delete <reel>…" is pressed in the menu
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
            <button
              data-delete-reel
              disabled={!project || !!busy}
              title={busy ? 'Wait for the current run to finish' : 'Delete this reel (script, voice, video)'}
              onClick={() => {
                setOpen(false)
                askDelete()
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-destructive hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{project ? `Delete ${project.name}…` : 'Delete this reel…'}</span>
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

/** The ▾ beside New reel: the title bar's New menu, with "New long-form…" (one 16:9 video from finished reels). */
function NewMenu({ projects, busy, onLongformCreated }: Pick<Props, 'projects' | 'busy' | 'onLongformCreated'>): JSX.Element {
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState(false)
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
    <div ref={box} className="no-drag relative flex">
      <Button
        data-new-menu
        size="icon"
        aria-label="More ways to start"
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-7 rounded-l-none border-l border-white/25"
        onClick={() => setOpen((o) => !o)}
        disabled={!!busy}
      >
        <ChevronDown />
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 top-10 z-50 w-[260px] rounded-xl border border-input bg-popover p-1.5 shadow-2xl">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              setDialog(true)
            }}
            className="flex w-full items-center gap-2.5 rounded-lg p-2.5 text-left text-sm hover:bg-accent"
          >
            <Film className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">New long-form…</span>
              <span className="block text-xs text-muted-foreground">One 16:9 video from finished reels</span>
            </span>
          </button>
        </div>
      )}
      {dialog && (
        <NewLongformDialog
          projects={projects}
          onClose={() => setDialog(false)}
          onCreated={(name) => {
            setDialog(false)
            onLongformCreated(name)
          }}
        />
      )}
    </div>
  )
}

/**
 * The title bar (header B, docs/app-layout.md): app-wide things only — logo, the reel picker (with Clean up and
 * Delete reel), the theme switch and New reel. Everything about the open reel sits in the reel bar under it (ReelBar.tsx).
 */
export const TitleBar = memo(function TitleBar({ project, projects, busy, onProject, onReelDeleted, onCleanedUp, onRefresh, onNew, onLongformCreated }: Props): JSX.Element {
  return (
    <header className="titlebar-drag flex h-[52px] shrink-0 items-center gap-3 border-b bg-titlebar pl-[84px] pr-3">
      <div className="flex shrink-0 items-center gap-2" title="vfx Studio">
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md bg-primary">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
            <polygon points="7 4 20 12 7 20" />
          </svg>
        </span>
        <span className="whitespace-nowrap font-semibold tracking-tight">vfx Studio</span>
      </div>

      <ReelPicker project={project} projects={projects} busy={busy} onProject={onProject} onNew={onNew} onReelDeleted={onReelDeleted} onCleanedUp={onCleanedUp} onRefresh={onRefresh} />

      <div className="min-w-0 flex-1" />

      {/* Match macOS / Light / Dark stays one click away, right beside New reel (Joe's pick, Dec 16) */}
      <div className="flex shrink-0 items-center gap-2.5">
        <ThemeSwitch />
        <div className="flex shrink-0">
          <Button data-new-reel className="no-drag rounded-r-none font-semibold" onClick={onNew} disabled={!!busy}>
            <Plus />
            New reel
          </Button>
          <NewMenu projects={projects} busy={busy} onLongformCreated={onLongformCreated} />
        </div>
      </div>
    </header>
  )
})
