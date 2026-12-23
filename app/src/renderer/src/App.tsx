import { FolderOpen } from 'lucide-react'
import type { Clip } from '../../shared/types'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { MediaBin } from '@/components/editor/MediaBin'
import { TitleBar } from '@/components/editor/TitleBar'
import { ReelBar, type Stages } from '@/components/editor/ReelBar'
import { useVfx } from '@/hooks/useVfx'
import { usePlayback } from '@/hooks/usePlayback'
import { useAudioEngine } from '@/hooks/useAudioEngine'
import { useFps } from '@/hooks/useFps'
import { useVoiceFx } from '@/hooks/useVoiceFx'
import { DEFAULT_FREE_VOICE } from '../../shared/types'
import type { VoiceChoice, VoiceFx } from '../../shared/types'
import { useVoiceEngine } from '@/hooks/useVoiceEngine'
import { Preview } from '@/components/editor/Preview'
import { useEffect, useRef, useState } from 'react'
import { Timeline } from '@/components/editor/Timeline'
import { RunConsole } from '@/components/editor/RunConsole'
import { useRuns } from '@/hooks/useRuns'
import { useEdits } from '@/hooks/useEdits'
import { RightPanel } from '@/components/editor/RightPanel'
import { Inspector } from '@/components/editor/Inspector'
import { Chat, type VoiceState } from '@/components/editor/Chat'
import { useStable } from '@/hooks/useStable'

export default function App(): JSX.Element {
  const vfx = useVfx()
  const { info, project } = vfx
  const pb = usePlayback(project?.duration ?? 0)
  useAudioEngine(project, pb.clock, pb.playing, pb.seekId)
  const { fps, setFps } = useFps()
  const { voiceFx, setVoiceFx } = useVoiceFx()
  // who speaks the open reel (script.json "voice.engine"); re-read after every run (project reloads)
  const summary = vfx.projects.find((p) => p.name === vfx.current) ?? null
  // a long-form has no script.json voice block: its voice lives in longform.json
  const engine = useVoiceEngine(summary?.longform ? null : vfx.current, project)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // switching reels: stop and go back to the start — the old position (and the voice scheduled from it) belongs to
  // the other reel, and may even be past this one's end
  const pbRef = useRef(pb)
  pbRef.current = pb
  useEffect(() => {
    pbRef.current.stop()
    pbRef.current.setTime(0)
    setSelectedId(null)
  }, [vfx.current])
  // new reel: after the chat writes the script → preview build → voice (ElevenLabs or the free voice, no terminal)
  const pendingVoice = useRef<string | null>(null)
  // the free voice picked but not installed yet: install it first (setup-voice run), then voice this reel
  const installFirst = useRef(false)
  // after the install: which reel to voice, and how (a normal take, or Regenerate's forced one)
  const voiceAfterInstall = useRef<{ project: string; kind: 'voice' | 'revoice' } | null>(null)
  // a timeline edit made while another run was busy: build it as soon as that run ends
  const pendingBuild = useRef<string | null>(null)
  const runs = useRuns((run) => {
    vfx.reload()
    vfx.loadProjects()
    // Export = render, then the review runs by itself
    if (run.kind === 'render' && run.code === 0) return void runs.start('review', run.project)
    if (run.kind === 'build' && run.project === pendingVoice.current) {
      pendingVoice.current = null
      if (run.code === 0 && installFirst.current) {
        installFirst.current = false
        voiceAfterInstall.current = { project: run.project, kind: 'voice' }
        return void runs.start('setup-voice', run.project)
      }
      if (run.code === 0) return void runs.start('voice', run.project)
    }
    if (run.kind === 'setup-voice') {
      const next = voiceAfterInstall.current
      voiceAfterInstall.current = null
      if (run.code === 0 && next) return void runs.start(next.kind, next.project)
    }
    if (pendingBuild.current) {
      const p = pendingBuild.current
      pendingBuild.current = null
      runs.start('build', p)
    }
  })
  // opening a reel: no voice yet (script written outside the chat, or the voice step failed) → make it with its engine
  // (make.sh --no-render also builds); preview out of date (voice re-made but never built in) → build it once
  const checked = useRef(new Set<string>())
  useEffect(() => {
    if (!project || project.draft || checked.current.has(project.name)) return
    checked.current.add(project.name)
    if (runs.active) return
    // a long-form's voice run voices its new lines (longform.json) and builds it, like a reel's
    if (!project.hasVoice && (project.lines.length || project.longform)) runs.start('voice', project.name)
    else if (project.stale) runs.start('build', project.name)
  }, [project, runs])
  const rebuild = (): void => {
    if (!vfx.current) return
    if (runs.active) pendingBuild.current = vfx.current
    else runs.start('build', vfx.current)
  }
  const edits = useEdits(project, vfx.patch, rebuild)
  // stable callbacks for the memo()'d panels — they re-render only when what they show changes
  const move = useStable(edits.move)
  const update = useStable(edits.update)
  const remove = useStable(edits.remove)
  const dropMedia = useStable(edits.dropMedia)
  const [tab, setTab] = useState('chat')
  const selected = project?.clips.find((c) => c.id === selectedId) ?? null
  const select = useStable((id: string | null): void => {
    setSelectedId(id)
    if (id) setTab('inspector')
  })
  const active = runs.active?.project === vfx.current ? runs.active?.kind : undefined
  const stages: Stages = {
    script: summary?.draft ? 'todo' : summary ? 'done' : 'todo',
    voice: active === 'voice' || active === 'make' || active === 'enhance' ? 'doing' : project?.hasVoice ? 'done' : 'todo',
    build: active === 'build' ? 'doing' : project?.hasBuild && !summary?.draft ? 'done' : 'todo',
    render: active === 'render' ? 'doing' : project?.hasFinal ? 'done' : 'todo'
  }

  /** + New reel: create new-reel (new-reel-2…), open it and focus the chat for the script */
  const [newKey, setNewKey] = useState(0)
  // the new reel's voice, picked in the chat composer — ElevenLabs unless Joe picks the free voice
  const [newVoice, setNewVoice] = useState<VoiceChoice>({ engine: 'elevenlabs', freeVoice: DEFAULT_FREE_VOICE })
  // the chat box's "Change voice" opens the title-bar voice popover
  const [voiceOpen, setVoiceOpen] = useState(0)
  const onChangeVoice = useStable(() => setVoiceOpen((n) => n + 1))
  // the reel picker re-reads every reel's state when it opens (renders / clean-ups done outside the app)
  const refreshReels = useStable(() => void vfx.loadProjects().catch(() => {}))
  const newReel = useStable(async (): Promise<void> => {
    setNewVoice({ engine: 'elevenlabs', freeVoice: DEFAULT_FREE_VOICE })
    const name = await window.api.createProject()
    await vfx.loadProjects()
    vfx.setCurrent(name)
    setSelectedId(null)
    pb.setTime(0)
    setTab('chat')
    setNewKey((k) => k + 1)
  })

  // New long-form made: open it — opening one with no voice yet voices its new lines and builds it (free voice)
  const openLongform = useStable(async (name: string): Promise<void> => {
    await vfx.loadProjects()
    vfx.setCurrent(name)
    setSelectedId(null)
    pb.setTime(0)
  })

  // the chat renames the new reel from its topic → follow it
  const currentRef = useRef(vfx.current)
  currentRef.current = vfx.current
  const onRenamed = useStable(async (to: string): Promise<void> => {
    currentRef.current = to
    await vfx.loadProjects()
    vfx.setCurrent(to)
  })
  // when the script is in and there's no voice yet, make it with the picked engine — no terminal
  const onChatDone = useStable(async (ok: boolean, newReel: boolean, edited: boolean): Promise<void> => {
    const name = currentRef.current
    await vfx.loadProjects()
    if (!ok || !name) return
    // a revision on an existing reel: the voice run rebuilds, and makes a new take only if the words changed
    if (!newReel) {
      if (runs.active) return
      const p = await window.api.getProject(name)
      // edited → new take only if the words changed; no voice yet (a failed run, an install done by hand) → make it
      if ((p.lines.length || p.longform) && (edited || !p.hasVoice)) runs.start('voice', name)
      return
    }
    const p = await window.api.getProject(name)
    if (!p.lines.length || runs.active) return
    // the composer's voice choice goes into script.json right before the first take (the chat may have rewritten it)
    const v = await window.api.setVoice(name, newVoice).catch(() => null)
    installFirst.current = !p.hasVoice && newVoice.engine === 'free' && !!v && !v.installed
    pendingVoice.current = p.hasVoice ? null : name
    runs.start('build', name)
  })
  // Stop on the new-reel checklist: the chat, the preview/voice run it started, and the voice that would follow
  const stopNewReel = useStable((): void => {
    pendingVoice.current = null
    pendingBuild.current = null
    window.api.stopChat()
    if (runs.active && runs.active.project === currentRef.current) runs.stop()
  })
  const stateOf = (kind: 'voice' | 'build', done: boolean): VoiceState => {
    const r = [...runs.runs].reverse().find((x) => x.kind === kind && x.project === vfx.current)
    return r && !r.done ? 'doing' : r?.done && r.code !== 0 ? 'failed' : r?.done || done ? 'done' : 'todo'
  }
  const voice = stateOf('voice', !!project?.hasVoice)
  const preview = stateOf('build', false)

  const setReaction = useStable(async (line: number, sticker: string): Promise<void> => {
    if (!vfx.current) return
    await window.api.setLineReaction(vfx.current, line, sticker)
    rebuild()
  })
  // a new voice preset: saved for every reel; the open reel's kept raw take is re-processed right away (no credits)
  const onVoiceFx = useStable(async (fx: VoiceFx): Promise<void> => {
    await setVoiceFx(fx)
    if (vfx.current && project?.hasVoice && !runs.active) runs.start('enhance', vfx.current)
  })
  // switching the open reel's voice: saved in script.json, then a voice run makes the take (or brings a kept one back);
  // the free voice installs itself first when it isn't on this Mac yet
  const onVoiceEngine = useStable(async (c: VoiceChoice): Promise<void> => {
    const name = vfx.current
    if (!name || runs.active) return
    const i = await engine.save(c)
    if (summary?.draft) setNewVoice(c) // a draft: the composer shows the same choice
    if (!i || summary?.draft || !project?.lines.length) return
    if (c.engine === 'free' && !i.installed) {
      voiceAfterInstall.current = { project: name, kind: 'voice' }
      return void runs.start('setup-voice', name)
    }
    runs.start('voice', name)
  })
  // Regenerate voice (title-bar voice popover): a fresh take of the current voice — or the first one if the reel has
  // none; the free voice installs itself first when it isn't on this Mac
  const onRegenerateVoice = useStable((): void => {
    const name = vfx.current
    if (!name || runs.active || summary?.draft || !project?.lines.length) return
    const kind = project.hasVoice ? 'revoice' : 'voice'
    if (engine.info?.engine === 'free' && !engine.info.installed) {
      voiceAfterInstall.current = { project: name, kind }
      return void runs.start('setup-voice', name)
    }
    runs.start(kind, name)
  })
  // the composer's picker on a draft: kept for the first take and saved in the draft's script.json right away
  const onNewVoice = useStable((c: VoiceChoice): void => {
    setNewVoice(c)
    void engine.save(c).catch(() => {})
  })
  const onReview = useStable(() => vfx.current && runs.start('review', vfx.current))
  const onExport = useStable(() => vfx.current && runs.start('render', vfx.current))
  const onDeleteClip = useStable((c: Clip) => {
    remove(c)
    setSelectedId(null)
  })
  const openReview = useStable(() => vfx.current && window.api.reveal(`output/${vfx.current}/review`))
  // the finished video's name varies (…-final_edit.mp4 / …-final-edit.mp4), so ask the project which one exists
  const showVideo = useStable(async (p: string) => {
    const { finalUrl } = await window.api.getProject(p)
    window.api.reveal(finalUrl ? decodeURIComponent(finalUrl.replace('vfx://root/', '')) : `output/${p}`)
  })

  // space = play/pause, ←/→ = 1 frame (⇧ = 1 second), unless typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      if (e.code === 'Space') {
        e.preventDefault()
        pb.toggle()
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        pb.setTime(e.key === 'Home' ? 0 : (project?.duration ?? 0))
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        pb.setTime(pb.clock.get() + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / fps))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pb, project?.duration, fps])

  if (info && !info.root) {
    return (
      <div className="titlebar-drag flex h-full flex-col items-center justify-center gap-4 text-center">
        <div className="text-lg font-semibold">Where is your vfx folder?</div>
        <p className="max-w-sm text-muted-foreground">Pick the folder with hyperframes/, scripts/ and input/ (usually ~/Desktop/vfx).</p>
        <Button className="no-drag" onClick={vfx.chooseRoot}>
          <FolderOpen />
          Choose folder
        </Button>
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="relative flex h-full flex-col">
        <TitleBar
          project={summary}
          projects={vfx.projects}
          busy={runs.active?.kind ?? null}
          onProject={vfx.setCurrent}
          onReelDeleted={() => void vfx.loadProjects()}
          onCleanedUp={() => void Promise.all([vfx.loadProjects(), vfx.reload()])}
          onRefresh={refreshReels}
          onNew={newReel}
          onLongformCreated={openLongform}
        />
        <ReelBar
          project={summary}
          stages={stages}
          busy={runs.active?.kind ?? null}
          onReview={onReview}
          onExport={onExport}
          fps={fps}
          onFps={setFps}
          voiceFx={voiceFx}
          onVoiceFx={onVoiceFx}
          voice={engine.info}
          onVoiceEngine={onVoiceEngine}
          voiceOpen={voiceOpen}
          onRegenerateVoice={onRegenerateVoice}
          canVoice={!!project?.lines.length && !summary?.draft}
        />
        <div className="flex min-h-0 flex-1">
          <MediaBin project={vfx.current} media={vfx.media} onImported={vfx.reload} onNew={newReel} />
          <Preview project={project} loading={vfx.loading} error={vfx.error} clock={pb.clock} playing={pb.playing} onTime={pb.setTime} onToggle={pb.toggle} fps={fps} />
          <RightPanel
            tab={tab}
            onTab={setTab}
            chat={
              <Chat
                project={vfx.current}
                available={info?.claudeAvailable ?? true}
                draft={!!summary?.draft}
                voice={voice}
                voiceChoice={newVoice}
                voiceInfo={engine.info}
                onVoiceChoice={onNewVoice}
                onChangeVoice={onChangeVoice}
                preview={preview}
                onRenamed={onRenamed}
                onDone={onChatDone}
                onStop={stopNewReel}
                newKey={newKey}
              />
            }
            inspector={
              <Inspector
                project={project}
                media={vfx.media}
                clip={selected}
                onMove={move}
                onUpdate={update}
                onDelete={onDeleteClip}
                onReaction={setReaction}
              />
            }
          />
        </div>
        <Timeline
          project={project}
          clock={pb.clock}
          selectedId={selectedId}
          onSeek={pb.setTime}
          onSelect={select}
          // a long-form's builder doesn't read overrides.json: its timeline is view-only
          onMove={project?.longform ? undefined : move}
          onDropMedia={project?.longform ? undefined : dropMedia}
          onDelete={project?.longform ? undefined : remove}
        />
        <RunConsole
          run={runs.last}
          onStop={runs.stop}
          onOpenReview={openReview}
          onShowVideo={showVideo}
        />
      </div>
    </TooltipProvider>
  )
}
