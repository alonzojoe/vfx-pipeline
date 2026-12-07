import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Folder, Trash2 } from 'lucide-react'
import type { CleanupResult } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/bytes'

export type DeleteRow = { key: string; label: string; sub?: string; bytes: number }

type Props = {
  title: string
  /** what happens, in one or two sentences (the total size and "can't be undone" are added) */
  intro: string
  rows: DeleteRow[]
  bytes: number
  /** the delete itself; the main process re-checks every path before it removes anything */
  run: () => Promise<CleanupResult>
  /** the line under "Freed …" once it's done */
  done: (r: CleanupResult) => string
  onClose: (result?: CleanupResult) => void
}

/**
 * Validation before any delete (docs/cleanup.md): lists what goes with its size and the total space it frees.
 * Nothing is deleted until the red button is pressed; Cancel, Escape or a click outside close it.
 */
export function DeleteDialog({ title, intro, rows, bytes, run, done, onClose }: Props): JSX.Element {
  const [state, setState] = useState<'confirm' | 'working' | 'done'>('confirm')
  const [result, setResult] = useState<CleanupResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const first = useRef<HTMLButtonElement>(null)
  const empty = rows.length === 0

  useEffect(() => first.current?.focus(), [state])
  useEffect(() => {
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && state !== 'working') onClose(result ?? undefined)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [state, result, onClose])

  const go = async (): Promise<void> => {
    setState('working')
    setError(null)
    try {
      setResult(await run())
      setState('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('confirm')
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && state !== 'working' && onClose(result ?? undefined)}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="flex max-h-[80vh] w-full max-w-[520px] flex-col rounded-xl border border-input bg-popover p-5 shadow-2xl">
        {state === 'done' && result ? (
          <>
            <h2 id="delete-title" className="flex items-center gap-2 text-base font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              Freed {formatBytes(result.freed)}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {done(result)}
              {result.skipped.length > 0 && ` Skipped ${result.skipped.length} that changed meanwhile.`}
            </p>
            <div className="mt-5 flex justify-end">
              <Button ref={first} onClick={() => onClose(result)}>
                Done
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 id="delete-title" className="text-base font-semibold">
              {empty ? 'Nothing to delete' : title}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {empty ? 'There’s nothing here to free right now.' : `${intro} Frees ${formatBytes(bytes)}. Deleted folders don’t go to the Trash — this can’t be undone.`}
            </p>
            {!empty && (
              <ul aria-label="What will be deleted" className="mt-4 min-h-0 flex-1 divide-y divide-border overflow-auto rounded-lg border border-input text-sm">
                {rows.map((r) => (
                  <li key={r.key} className="flex items-start gap-3 px-3 py-2">
                    <Folder className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.label}</span>
                      {r.sub && <span className="block truncate text-xs text-muted-foreground">{r.sub}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatBytes(r.bytes)}</span>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="mt-3 text-sm text-destructive">Couldn’t delete: {error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button ref={first} variant="outline" disabled={state === 'working'} onClick={() => onClose()}>
                {empty ? 'Close' : 'Cancel'}
              </Button>
              {!empty && (
                <Button variant="destructive" disabled={state === 'working'} onClick={() => void go()}>
                  <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {state === 'working' ? 'Deleting…' : `Delete · ${formatBytes(bytes)}`}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
