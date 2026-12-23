import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Film } from 'lucide-react'
import type { ProjectSummary } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props = {
  /** every project, newest first (long-forms are left out: a chapter is a reel) */
  projects: ProjectSummary[]
  onClose: () => void
  /** the long-form was made: open it */
  onCreated: (name: string) => void
}

/**
 * New long-form (docs/long-form.md): tick finished reels (4–6 suggested, 2 at least), put them in order, name it.
 * The main process runs scripts/new-longform.sh, which checks every reel's render again.
 */
export function NewLongformDialog({ projects, onClose, onCreated }: Props): JSX.Element {
  const reels = projects.filter((p) => !p.longform)
  const [title, setTitle] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => first.current?.focus(), [])
  useEffect(() => {
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !working) onClose()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [working, onClose])

  const toggle = (name: string): void => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]))
  const move = (i: number, by: number): void =>
    setPicked((p) => {
      const next = [...p]
      ;[next[i], next[i + by]] = [next[i + by], next[i]]
      return next
    })
  const ok = picked.length >= 3 && /[a-z0-9]/i.test(title)

  const make = async (): Promise<void> => {
    setWorking(true)
    setError(null)
    try {
      onCreated(await window.api.createLongform(title.trim(), picked))
    } catch (e) {
      // "Error invoking remote method '…': Error: ✗ x has no finished render…" → the script's own line
      setError(String(e instanceof Error ? e.message : e).replace(/^.*?Error: /, ''))
      setWorking(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !working && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="longform-title" className="flex max-h-[85vh] w-full max-w-[560px] flex-col gap-4 rounded-xl border border-input bg-popover p-5 shadow-2xl">
        <div>
          <h2 id="longform-title" className="flex items-center gap-2 text-base font-semibold">
            <Film className="h-5 w-5 text-primary" aria-hidden="true" />
            New long-form
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">One 16:9 video made from your finished reels, one chapter each. Pick 4 to 6 (at least 3: YouTube shows chapters only from 3).</p>
        </div>

        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Title
          <Input ref={first} value={title} maxLength={80} placeholder="Nature’s mix-ups" onChange={(e) => setTitle(e.target.value)} disabled={working} />
        </label>

        <ul aria-label="Reels" className="min-h-[120px] flex-1 divide-y divide-border overflow-auto rounded-lg border border-input text-sm">
          {reels.map((r) => {
            const i = picked.indexOf(r.name)
            return (
              <li key={r.name}>
                <label className={cn('flex items-center gap-3 px-3 py-2', r.hasFinal ? 'cursor-pointer hover:bg-accent' : 'cursor-not-allowed opacity-50')}>
                  <input type="checkbox" className="h-4 w-4 accent-primary" checked={i >= 0} disabled={!r.hasFinal || working} onChange={() => toggle(r.name)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.name}</span>
                    {!r.hasFinal && <span className="block text-xs text-muted-foreground">no finished render yet</span>}
                  </span>
                  {i >= 0 && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">{i + 1}</span>}
                </label>
              </li>
            )
          })}
        </ul>

        {picked.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs text-muted-foreground">Chapter order</div>
            <ol aria-label="Chapter order" className="flex flex-col gap-1">
              {picked.map((name, i) => (
                <li key={name} className="flex items-center gap-2 rounded-md bg-surface-2 py-1 pl-3 pr-1 text-sm">
                  <span className="w-4 shrink-0 text-xs font-bold text-primary">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Move ${name} up`} disabled={i === 0 || working} onClick={() => move(i, -1)}>
                    <ChevronUp />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Move ${name} down`} disabled={i === picked.length - 1 || working} onClick={() => move(i, 1)}>
                    <ChevronDown />
                  </Button>
                </li>
              ))}
            </ol>
          </div>
        )}

        {error && (
          <p role="alert" className="select-text text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          {picked.length > 6 && <span className="mr-auto text-xs text-muted-foreground">More than 6 makes a long video — 4 to 6 works best.</span>}
          <Button variant="outline" disabled={working} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!ok || working} onClick={() => void make()}>
            {working ? 'Making…' : picked.length < 3 ? 'Pick at least 3 reels' : `Make long-form · ${picked.length} chapters`}
          </Button>
        </div>
      </div>
    </div>
  )
}
