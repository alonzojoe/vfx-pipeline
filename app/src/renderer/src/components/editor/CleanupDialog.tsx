import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Folder, Trash2 } from 'lucide-react'
import type { CleanupPlan, CleanupResult } from '../../../../shared/types'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/bytes'

type Props = {
  /** what would be emptied, measured when the dialog opened */
  plan: CleanupPlan
  onClose: (result?: CleanupResult) => void
}

/**
 * Clean up confirmation (docs/cleanup.md): lists every folder inside each reel's output folder with its size and the
 * total it frees. Nothing is deleted until "Clean up" is pressed; the main process re-checks every path again.
 */
export function CleanupDialog({ plan, onClose }: Props): JSX.Element {
  const [state, setState] = useState<'confirm' | 'working' | 'done'>('confirm')
  const [result, setResult] = useState<CleanupResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const empty = plan.folders === 0

  useEffect(() => cancel.current?.focus(), [])
  useEffect(() => {
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && state !== 'working') onClose(result ?? undefined)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [state, result, onClose])

  const run = async (): Promise<void> => {
    setState('working')
    setError(null)
    try {
      const r = await window.api.runCleanup(plan.reels.flatMap((reel) => reel.folders.map((f) => f.path)))
      setResult(r)
      setState('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('confirm')
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && state !== 'working' && onClose(result ?? undefined)}>
      <div role="dialog" aria-modal="true" aria-labelledby="cleanup-title" className="flex max-h-[80vh] w-full max-w-[520px] flex-col rounded-xl border border-input bg-popover p-5 shadow-2xl">
        {state === 'done' && result ? (
          <>
            <h2 id="cleanup-title" className="flex items-center gap-2 text-base font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              Freed {formatBytes(result.freed)}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Emptied {result.removed} {result.removed === 1 ? 'folder' : 'folders'} in {result.reels} {result.reels === 1 ? 'reel' : 'reels'}. Your videos are untouched.
              {result.skipped.length > 0 && ` Skipped ${result.skipped.length} that changed meanwhile.`}
            </p>
            <div className="mt-5 flex justify-end">
              <Button ref={cancel} onClick={() => onClose(result)}>
                Done
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 id="cleanup-title" className="text-base font-semibold">
              {empty ? 'Nothing to clean up' : 'Clean up the reels folder?'}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {empty
                ? 'No reel has folders next to its video right now.'
                : `Empties ${plan.folders} ${plan.folders === 1 ? 'folder' : 'folders'} inside ${plan.reels.length} ${plan.reels.length === 1 ? 'reel' : 'reels'} and frees ${formatBytes(plan.bytes)}. Each reel's video, script and voice stay. The folders are deleted, not moved to the Trash — this can't be undone.`}
            </p>
            {!empty && (
              <ul aria-label="Folders to empty" className="mt-4 min-h-0 flex-1 divide-y divide-border overflow-auto rounded-lg border border-input text-sm">
                {plan.reels.map((reel) => (
                  <li key={reel.name} className="flex items-start gap-3 px-3 py-2">
                    <Folder className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{reel.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{reel.folders.map((f) => f.path.split('/')[2] + '/').join(', ')}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatBytes(reel.bytes)}</span>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="mt-3 text-sm text-destructive">Couldn’t clean up: {error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button ref={cancel} variant="outline" disabled={state === 'working'} onClick={() => onClose()}>
                {empty ? 'Close' : 'Cancel'}
              </Button>
              {!empty && (
                <Button variant="destructive" disabled={state === 'working'} onClick={() => void run()}>
                  <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {state === 'working' ? 'Cleaning up…' : `Clean up · ${formatBytes(plan.bytes)}`}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
