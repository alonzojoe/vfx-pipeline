import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { FastForward, Pause, Play, Rewind, SkipBack, SkipForward, Maximize, Minimize } from 'lucide-react'
import type { ProjectDetail } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useTime, type Clock } from '@/hooks/usePlayback'

type Props = {
  project: ProjectDetail | null
  loading: boolean
  /** why the reel couldn't be read, when it couldn't */
  error: string | null
  /** the playhead — only the small parts below that show it subscribe, so playback doesn't re-render the panel */
  clock: Clock
  playing: boolean
  onTime: (t: number) => void
  onToggle: () => void
  /** export frame rate — shown on the canvas */
  fps: number
}

/** Leave full screen if anything is in it (no-op otherwise). */
const exitFullscreen = (): void => {
  if (document.fullscreenElement) document.exitFullscreen().catch((e) => console.warn('exit full screen failed:', e))
}

/** Seeks the composition (or the FINAL video) to the playhead on every frame. Renders nothing. */
function FollowPlayhead(props: {
  clock: Clock
  frame: RefObject<HTMLIFrameElement>
  video: RefObject<HTMLVideoElement>
  ready: boolean
  final: boolean
  playing: boolean
}): null {
  const { clock, frame, video, ready, final, playing } = props
  const time = useTime(clock)
  useEffect(() => {
    if (ready && !final) frame.current?.contentWindow?.postMessage({ type: 'vfx:seek', t: time }, '*')
  }, [frame, time, ready, final])
  // Final mp4 mode follows the same clock
  useEffect(() => {
    const v = video.current
    if (!final || !v) return
    if (playing && v.paused) v.play().catch(() => {})
    if (!playing && !v.paused) v.pause()
    if (Math.abs(v.currentTime - time) > (playing ? 0.25 : 0.01)) v.currentTime = time
  }, [video, final, playing, time])
  return null
}

function TimeReadout({ clock, duration }: { clock: Clock; duration: number }): JSX.Element {
  const time = useTime(clock)
  return (
    <span className="tabular font-mono text-xs text-foreground">
      {fmt(time)} <span className="text-muted-foreground">/ {fmt(duration)}</span>
    </span>
  )
}

/** The reel itself: the HyperFrames composition in an iframe, seeked frame-accurately to the playhead. */
export const Preview = memo(function Preview({ project, loading, error, clock, playing, onTime, onToggle, fps }: Props): JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  // the panel's free space; the frame (reel 9:16, long-form 16:9 — from the composition) is fitted into it
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const [ready, setReady] = useState(false)
  const [safe, setSafe] = useState(true)
  const [final, setFinal] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setRoom({ width, height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // a new URL per build reloads the composition once when the project is rebuilt (a timeline move changes only builtAt)
  const composition = project ? `${project.compositionUrl}?v=${project.builtAt}` : ''
  // …and so does coming back from the Rendered video: not ready again until it loads, then it seeks to the playhead
  useEffect(() => setReady(false), [composition, final])

  useEffect(() => {
    const onMsg = (e: MessageEvent): void => {
      if (e.data?.type === 'vfx:ready' && e.source === frame.current?.contentWindow) setReady(true)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  // fullscreen: the preview panel (reel + controls) fills the screen; Escape (or the button) brings it back.
  // Chromium usually handles Esc itself — the listener is a backup in case Electron doesn't.
  useEffect(() => {
    const onChange = (): void => setIsFullscreen(document.fullscreenElement === panel.current)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') exitFullscreen()
    }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) exitFullscreen()
    else panel.current?.requestFullscreen().catch((e) => console.warn('full screen refused:', e))
  }

  const W = project?.width ?? 1080
  const H = project?.height ?? 1920
  const scale = room.width ? Math.max(0.05, Math.min((room.width - 32) / W, (room.height - 32) / H)) : 0.25
  const w = W * scale
  const h = H * scale
  // the Shorts/Reels UI zones only exist on a 9:16 reel
  const vertical = H > W

  return (
    <main ref={panel} aria-label="Preview" className="flex min-w-0 flex-1 flex-col bg-background">
      <FollowPlayhead clock={clock} frame={frame} video={video} ready={ready} final={final} playing={playing} />
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-subtle px-3.5 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">Preview</span>
        <span>
          {W} × {H} · {fps} fps
        </span>
        <div className="flex-1" />
        {project?.finalUrl && (
          <label className="flex items-center gap-2">
            <Switch checked={final} onCheckedChange={setFinal} aria-label="Show the rendered FINAL video" />
            Rendered
          </label>
        )}
        {vertical && (
          <label className="flex items-center gap-2">
            <Switch checked={safe} onCheckedChange={setSafe} aria-label="Show safe zones" />
            Safe zones
          </label>
        )}
      </div>

      <div ref={box} className="relative flex min-h-0 flex-1 items-center justify-center">
        {project?.draft ? (
          <div
            className="flex flex-col items-center justify-center gap-5 rounded-xl border-2 border-dashed border-input p-6 text-center"
            style={{ width: w, height: h }}
          >
            <div className="text-[15px] font-semibold">Your reel appears here</div>
            <ol className="flex flex-col gap-3 text-left text-sm text-foreground">
              {['Paste your script in the chat', 'I build the cards + the voice', 'Tweak on the timeline, export'].map((t, i) => (
                <li key={t} className="flex items-center gap-2.5">
                  <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', i === 0 ? 'bg-primary text-white' : 'bg-secondary')}>
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
        ) : project ? (
          <div className="relative overflow-hidden rounded-xl shadow-[0_0_0_1px_hsl(var(--border)),0_30px_60px_rgba(0,0,0,.35)]" style={{ width: w, height: h }}>
            {final && project.finalUrl ? (
              <video ref={video} src={project.finalUrl} className="h-full w-full" playsInline />
            ) : (
              <iframe
                key={composition}
                ref={frame}
                title="Reel preview"
                src={composition}
                className={cn('pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white', !ready && 'opacity-0')}
                style={{ width: W, height: H, transform: `scale(${scale})` }}
              />
            )}
            {safe && vertical && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                {/* platform UI zones from REVIEW.md: top 200px, bottom 350px, right 120px between y 1000–1700 */}
                <div className="absolute inset-x-0 top-0 border-b border-dashed border-primary bg-primary/15" style={{ height: 200 * scale }} />
                <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-primary bg-primary/15" style={{ height: 350 * scale }} />
                <div className="absolute right-0 border-l border-dashed border-primary bg-primary/15" style={{ top: 1000 * scale, height: 700 * scale, width: 120 * scale }} />
              </div>
            )}
          </div>
        ) : error ? (
          <p role="alert" className="max-w-sm select-text text-center text-muted-foreground">Couldn't open this reel: {error}</p>
        ) : loading ? null : (
          <p className="text-muted-foreground">No project yet — paste a script in the chat to make one.</p>
        )}
      </div>

      <div className="relative flex h-[50px] shrink-0 items-center justify-center gap-3 border-t border-subtle">
        <Button variant="ghost" size="icon" aria-label="Go to start" title="Start (Home)" onClick={() => onTime(0)} disabled={!project}>
          <SkipBack />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Back 1 second" title="Back 1s (⇧←)" onClick={() => onTime(clock.get() - 1)} disabled={!project}>
          <Rewind />
        </Button>
        <button
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={onToggle}
          disabled={!project}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-foreground text-background hover:opacity-90 disabled:opacity-40"
        >
          {playing ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
        </button>
        <Button variant="ghost" size="icon" aria-label="Forward 1 second" title="Forward 1s (⇧→)" onClick={() => onTime(clock.get() + 1)} disabled={!project}>
          <FastForward />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Go to end" title="End (End)" onClick={() => onTime(project?.duration ?? 0)} disabled={!project}>
          <SkipForward />
        </Button>
        <TimeReadout clock={clock} duration={project?.duration ?? 0} />
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-3"
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
          title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
          onClick={toggleFullscreen}
          disabled={!project}
        >
          {isFullscreen ? <Minimize /> : <Maximize />}
        </Button>
      </div>
    </main>
  )
})
