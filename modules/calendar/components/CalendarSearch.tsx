'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { plural, rangeText, shortDay } from '../format'
import { KINDS } from '../kinds'
import { countHits, searchItems } from '../search'
import type { CalendarItem } from '../types'
import { KindShape } from './KindShape'

const SHOWN = 8

/** True while the person is typing somewhere: a key press then belongs to that field, not to the calendar. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/**
 * Search from the toolbar. A button opens a small panel with a search box (so does the "/" key), and typing lists the
 * entries that match: the name, the person, the course or the kind. Choosing one, with a click or Enter, takes the
 * calendar to that day. It follows the combobox pattern: the arrows move through the list while the focus stays in the
 * box, Escape closes it and gives the focus back to the button. It looks through the year the calendar has loaded.
 */
export function CalendarSearch({
  items,
  today,
  year,
  buttonClassName,
  onPick,
}: {
  /** Every entry, whatever the layer buttons show: a hidden kind can still be found. */
  items: CalendarItem[]
  today: string
  /** The year the entries cover, said in the panel so nobody wonders why last year's holiday is not there. */
  year: number
  buttonClassName: string
  /** Called with the day to go to. */
  onPick: (date: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const panelId = useId()
  const listId = `${panelId}-results`

  const hits = useMemo(() => searchItems(items, query, today, SHOWN), [items, query, today])
  const total = useMemo(() => countHits(items, query, today), [items, query, today])
  const typed = query.trim().length > 0
  const current = hits.length ? Math.min(active, hits.length - 1) : -1

  // "/" opens the search from anywhere on the page, as it does on most sites.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return
      event.preventDefault()
      setOpen(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  const pick = (index: number) => {
    const hit = hits[index]
    if (!hit) return
    setOpen(false)
    setQuery('')
    setActive(0)
    onPick(hit.jumpTo)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (event.key === 'ArrowDown' && hits.length) {
      event.preventDefault()
      setActive((current + 1) % hits.length)
    } else if (event.key === 'ArrowUp' && hits.length) {
      event.preventDefault()
      setActive((current - 1 + hits.length) % hits.length)
    } else if (event.key === 'Enter' && current >= 0) {
      event.preventDefault()
      pick(current)
    }
  }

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
        aria-label="Search the calendar"
        title="Search the calendar (/)"
        onClick={() => setOpen((value) => !value)}
      >
        <Search size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Search the calendar"
          className="absolute right-0 top-full z-30 mt-2 w-[24rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--cal-line)] bg-[var(--cal-card)] p-2.5 shadow-[var(--shadow-popover)]"
        >
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Search the calendar"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Name, person, course or kind"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="min-h-10 w-full rounded-xl border border-[var(--cal-line)] bg-[var(--cal-canvas)] px-3 text-[14px] text-[var(--text)] placeholder:text-[var(--cal-mute)] focus-visible:outline-2 focus-visible:outline-[var(--g1)]"
          />
          {hits.length > 0 && (
            <ul id={listId} role="listbox" aria-label="Matches" className="mt-2 flex flex-col gap-1">
              {hits.map((hit, index) => {
                const on = index === current
                const when = rangeText(hit.item) || shortDay(hit.item.start)
                return (
                  // The keyboard works through the search box (arrows and Enter), so the options need no key handlers.
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                  <li
                    key={hit.item.key}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={on}
                    tabIndex={-1}
                    // Keep the focus in the search box so the arrows keep working after a click.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(index)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[var(--cal-hover)] ${
                      on ? 'bg-[var(--cal-select)] shadow-[inset_0_0_0_1px_var(--cal-select-line)]' : ''
                    }`}
                  >
                    <KindShape kind={hit.item.kind} size={9} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-bold text-[var(--text-heading)]">
                          {hit.item.title}
                        </span>
                        {hit.count > 1 && (
                          <span className="shrink-0 rounded-full border border-[var(--cal-line)] px-2 py-px text-[11px] font-bold text-[var(--text)]">
                            {hit.item.kind === 'batch' ? plural(hit.count, 'batch', 'batches') : `×${hit.count}`}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[12px] text-[var(--cal-mute)]">
                        {KINDS[hit.item.kind].label} · {when}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {/* A plain element with aria-live: role="status" would be forced to the accent colour by the global CSS. */}
          <p aria-live="polite" className="px-1.5 pb-0.5 pt-2 text-[12px] text-[var(--cal-mute)]">
            {!typed
              ? `Searches ${year}. Try a name, a person, a course, or "holiday".`
              : hits.length === 0
                ? `Nothing in ${year} matches “${query.trim()}”.`
                : total > hits.length
                  ? `${plural(hits.length, 'match', 'matches')} shown of ${total}: keep typing to narrow it.`
                  : plural(total, 'match', 'matches')}
          </p>
        </div>
      )}
    </div>
  )
}
