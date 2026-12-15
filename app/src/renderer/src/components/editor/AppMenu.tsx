import { useEffect, useRef, useState } from 'react'
import { Check, Monitor, Moon, MoreHorizontal, Sun } from 'lucide-react'
import type { ThemeSource } from '../../../../shared/types'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'

const THEMES: { value: ThemeSource; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Match macOS', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon }
]

/**
 * The ⋯ menu at the end of the title bar: settings you change once in a while, not every reel (docs/app-layout.md).
 * Appearance (Match macOS / Light / Dark) lives here — saved across restarts, applied before the window paints.
 */
export function AppMenu(): JSX.Element {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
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
  return (
    <div ref={box} className="no-drag relative">
      <button
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        title="More"
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-input bg-surface-2 text-muted-foreground hover:bg-surface-3 hover:text-foreground"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="More" className="absolute right-0 top-10 z-50 w-[220px] rounded-xl border border-input bg-popover p-1.5 shadow-2xl">
          <div className="px-2.5 pb-1 pt-1.5 text-xs text-muted-foreground">Appearance</div>
          {THEMES.map(({ value, label, icon: Icon }) => {
            const on = theme?.source === value
            return (
              <button
                key={value}
                role="menuitemradio"
                aria-checked={on}
                onClick={() => {
                  setTheme(value)
                  setOpen(false)
                }}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent', on && 'font-medium')}
              >
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {on && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
