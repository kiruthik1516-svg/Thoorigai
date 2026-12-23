'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { itemsOn, weekDays, weekKeyTarget } from '../grid'
import { longDay, rangeText, WEEKDAY_SHORT, weekLabel } from '../format'
import { chipParts } from '../items'
import { KINDS } from '../kinds'
import type { DayStatus } from '../off-days'
import type { CalendarItem } from '../types'
import { KindShape } from './KindShape'
import { useSlide, type Slide } from './useSlide'

function tagOf(status: DayStatus): string {
  if (status.state === 'weekly-off') return 'Off'
  if (status.state === 'holiday' || status.state === 'closed') return 'Day off'
  if (status.state === 'half-day') return 'Half day'
  return ''
}

/** One day's entries, as full cards and not cut-off bars, because a week has the room. */
function DayEntries({ items }: { items: CalendarItem[] }) {
  if (items.length === 0) return <div className="min-h-2 flex-1" />
  return (
    <ul className="flex flex-1 flex-col gap-1.5 px-2 pb-2 sm:flex-row sm:flex-wrap sm:content-start sm:p-2.5 2xl:flex-col 2xl:flex-nowrap 2xl:pt-0">
      {items.map((item) => {
        const { prefix, name, tooltip } = chipParts(item)
        const range = rangeText(item)
        return (
          <li
            key={item.key}
            title={tooltip}
            className={`rounded-xl border px-2.5 py-2 text-[12.5px] font-semibold leading-snug sm:min-w-40 sm:max-w-64 2xl:min-w-0 2xl:max-w-none ${KINDS[item.kind].chip}`}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide">
              <KindShape kind={item.kind} size={8} />
              {prefix}
            </span>
            <span className="mt-0.5 block break-words">{name}</span>
            {range && <span className="mt-0.5 block text-[11.5px] font-medium">{range}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The week as seven day tiles. Each day's header is the button that selects it (one tab stop, the arrows move by a
 * day or a week, Page Up and Page Down by a week) and the day's entries sit under it. On a wide screen the seven
 * tiles stand side by side and fill the height (from 1536 pixels wide, where each has the room for a name); on
 * a narrower one each day is a row, with its entries beside the date.
 * If one day has more than the height holds, the whole week scrolls together (the tiles stay level), and only then
 * does the week become a stop for the keyboard, so it can be scrolled without a mouse.
 */
export function WeekView({
  date,
  today,
  items,
  statusOf,
  onSelect,
  onMove,
  slide,
}: {
  /** The selected day: it decides the week shown and holds the one tab stop. */
  date: string
  today: string
  /** What the layers let through. */
  items: CalendarItem[]
  statusOf: (date: string) => DayStatus
  onSelect: (date: string) => void
  /** Called with where the keyboard wants the focus to go. */
  onMove: (next: string) => void
  slide?: Slide | null
}) {
  const root = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useSlide(root, slide)

  useEffect(() => {
    const element = root.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => setScrolls(element.scrollHeight > element.clientHeight)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    // The tiles grow when an entry is added, which does not resize the area they scroll in.
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  }, [date, items])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = weekKeyTarget(event.key, event.shiftKey, date)
    if (!next) return
    event.preventDefault()
    onMove(next)
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={`Week of ${weekLabel(date)}`}
      aria-describedby="calendar-keys"
      {...(scrolls ? { tabIndex: 0 } : {})}
      className="border-t border-[var(--cal-line)] xl:min-h-0 xl:flex-1 xl:overflow-y-auto"
    >
      <div className="grid min-h-full grid-cols-1 gap-2 p-2.5 sm:p-3 2xl:grid-cols-7">
        {weekDays(date).map((day, index) => {
          const status = statusOf(day)
          const selected = day === date
          const isToday = day === today
          const off = status.state === 'holiday' || status.state === 'closed'
          const here = itemsOn(day, items)
          const tag = tagOf(status)
          // The same layers as the month: a working day is the panel, a day off the team has a rose wash, the weekly off
          // sits back, and the selected day is lifted and outlined.
          const tint = selected
            ? 'bg-[var(--cal-select)] shadow-[inset_0_0_0_1px_var(--cal-select-line)]'
            : off
              ? 'bg-[var(--cal-off)]'
              : status.state === 'weekly-off'
                ? 'bg-[var(--cal-canvas)]'
                : 'bg-[var(--cal-panel)]'
          const label = [
            longDay(day),
            isToday ? 'today' : '',
            status.state === 'weekly-off' ? 'weekly off' : '',
            status.state === 'half-day' ? 'half day' : '',
            here.length ? `${here.length} ${here.length === 1 ? 'entry' : 'entries'}` : 'nothing scheduled',
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <section
              key={day}
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--cal-line)] sm:flex-row 2xl:flex-col ${tint}`}
            >
              <button
                type="button"
                data-date={day}
                tabIndex={selected ? 0 : -1}
                aria-pressed={selected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={label}
                onClick={() => onSelect(day)}
                onKeyDown={onKeyDown}
                className="flex min-h-14 shrink-0 cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-0.5 p-2.5 text-left text-[var(--text)] hover:bg-[var(--cal-hover)] focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-[var(--g1)] sm:w-40 sm:flex-col sm:items-start sm:justify-center sm:gap-1 2xl:w-auto 2xl:flex-row 2xl:items-center 2xl:gap-x-2.5"
              >
                <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--cal-mute)]">
                  {WEEKDAY_SHORT[index]}
                </span>
                {/* Today is the accent ring and dot on the number; the selected day is the lifted tile. */}
                <span
                  className={`relative grid h-7 min-w-7 place-items-center rounded-full px-1 text-[15px] font-extrabold ${
                    isToday ? 'text-[var(--text-heading)] ring-2 ring-inset ring-[var(--g1)]' : ''
                  }`}
                >
                  {isToday && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[var(--g1)] ring-2 ring-[var(--cal-panel)]"
                    />
                  )}
                  {Number(day.slice(8))}
                </span>
                {tag && <span className="text-[11px] font-bold text-[var(--cal-mute)] 2xl:ml-auto">{tag}</span>}
              </button>
              <DayEntries items={here} />
            </section>
          )
        })}
      </div>
    </div>
  )
}
