'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Keyboard } from 'lucide-react'

type Shortcut = { keys: readonly string[]; does: string }

const DAYS: readonly Shortcut[] = [
  { keys: ['←', '→'], does: 'Previous or next day' },
  { keys: ['↑', '↓'], does: 'Previous or next week' },
  { keys: ['Home', 'End'], does: 'First or last day of the week' },
]

/** The keys each view answers to (the W3C date grid pattern): a page is a month on the month and a week on the week. */
const SHORTCUTS: Record<'month' | 'week', readonly Shortcut[]> = {
  month: [
    ...DAYS,
    { keys: ['Page Up', 'Page Down'], does: 'Previous or next month' },
    { keys: ['Shift', 'Page Up / Down'], does: 'Previous or next year' },
  ],
  week: [
    ...DAYS,
    { keys: ['Page Up', 'Page Down'], does: 'Previous or next week' },
    { keys: ['Shift', 'Page Up / Down'], does: 'Previous or next month' },
  ],
}

/**
 * A toolbar button that opens a small list of the month grid's keyboard shortcuts. It closes on Escape (the focus goes
 * back to the button), on a click outside, and when the focus leaves it. The grid's own description for screen
 * readers stays in the page: this is the same help, shown only to people who ask for it.
 */
export function KeyboardHints({ view, buttonClassName }: { view: 'month' | 'week'; buttonClassName: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open])

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts"
        onClick={() => setOpen((current) => !current)}
      >
        <Keyboard size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={`Keyboard shortcuts for the ${view}`}
          className="absolute right-0 top-full z-30 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--cal-line)] bg-[var(--cal-card)] p-3.5 shadow-[var(--shadow-popover)]"
        >
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[var(--mute)]">On the {view}</p>
          <dl className="flex flex-col gap-2">
            {SHORTCUTS[view].map((shortcut) => (
              <div key={shortcut.does} className="flex items-center justify-between gap-3">
                <dt className="flex shrink-0 items-center gap-1">
                  {shortcut.keys.map((key) => (
                    <kbd
                      key={key}
                      className="rounded-md border border-[var(--cal-line)] bg-[var(--cal-canvas)] px-1.5 py-0.5 font-sans text-[11.5px] font-bold text-[var(--text)]"
                    >
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd className="text-right text-[12.5px] text-[var(--mute)]">{shortcut.does}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  )
}
