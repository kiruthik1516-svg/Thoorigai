'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { assignLanes, barsOn, itemsOn, keyTarget, monthGrid, type BarPart } from '../grid'
import { longDay, MONTH_NAMES, monthLabel, WEEKDAY_FULL, WEEKDAY_SHORT } from '../format'
import { chipParts } from '../items'
import { KINDS } from '../kinds'
import type { DayStatus } from '../off-days'
import type { CalendarItem } from '../types'
import { KindShape } from './KindShape'
import { useSlide, type Slide } from './useSlide'

const BAR_HEIGHT = 21
/** Rows of bars a cell draws before it says "+n more", where the page scrolls and every cell grows to fit. */
const SHOWN_LANES = 3
/** Most rows of bars a cell draws, however tall it is. */
const MOST_LANES = 4
/** The room a cell keeps for itself: its padding, the day number, the gap under it and a "+n more" line. */
const CELL_CHROME = 58
/** A bar and the gap under it. */
const LANE_HEIGHT = BAR_HEIGHT + 4

/** How many rows of bars fit in a cell of this height. At least one, so a day always shows something. */
export function lanesThatFit(cellHeight: number): number {
  return Math.min(MOST_LANES, Math.max(1, Math.floor((cellHeight - CELL_CHROME) / LANE_HEIGHT)))
}

function Bar({ part }: { part: BarPart }) {
  const { item, label, joinsLeft, joinsRight } = part
  const { prefix, name, tooltip } = chipParts(item)
  const radius = joinsLeft && joinsRight ? '0' : joinsLeft ? '0 6px 6px 0' : joinsRight ? '6px 0 0 6px' : '6px'
  return (
    <span
      // The whole title, what it is and when, for a bar too narrow to say it.
      title={tooltip}
      className={`flex items-center gap-1.5 overflow-hidden whitespace-nowrap border px-1.5 text-[11.5px] font-semibold ${KINDS[item.kind].chip}`}
      style={{
        height: BAR_HEIGHT,
        borderRadius: radius,
        marginLeft: joinsLeft ? -6 : 0,
        marginRight: joinsRight ? -7 : 0,
      }}
    >
      {label && <KindShape kind={item.kind} size={8} />}
      {label && (
        <span className="min-w-0 truncate">
          <span className="font-extrabold">{prefix}</span>
          <span aria-hidden="true">{' · '}</span>
          {name}
        </span>
      )}
    </span>
  )
}

function cellTag(status: DayStatus, inMonth: boolean): string {
  if (!inMonth) return ''
  if (status.state === 'weekly-off') return 'Off'
  if (status.state === 'holiday' || status.state === 'closed') return 'Day off'
  if (status.state === 'half-day') return 'Half day'
  return ''
}

/**
 * The month as a grid of days: one tab stop, arrow keys move by a day or a week, Home and End to the ends of the
 * week, Page Up and Page Down by a month and with Shift by a year (the W3C date grid pattern). A multi-day entry is
 * one bar that keeps its row across the days. Phones get the day number and a few shapes: tap a day for the details.
 */
export function MonthGrid({
  date,
  today,
  items,
  statusOf,
  onSelect,
  onMove,
  slide,
}: {
  /** The selected day: it decides the month shown and holds the one tab stop. */
  date: string
  today: string
  /** What the layers let through. */
  items: CalendarItem[]
  statusOf: (date: string) => DayStatus
  onSelect: (date: string) => void
  /** Called with where the keyboard wants the focus to go. */
  onMove: (next: string) => void
  /** Set each time the month changes, so the new one slides in from its side. */
  slide?: Slide | null
}) {
  const weeks = useMemo(() => monthGrid(date), [date])
  const weekCount = weeks.length
  const gridRef = useRef<HTMLDivElement>(null)
  useSlide(gridRef, slide)
  const [lanesShown, setLanesShown] = useState(SHOWN_LANES)

  // On a wide screen (1280 and up) the month fills the height it is given, so the weeks share it equally and each
  // day shows as many bars as fit (the rest become "+n more"). Below that the page scrolls and every day grows.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      if (!window.matchMedia('(min-width: 1280px)').matches) return setLanesShown(SHOWN_LANES)
      const header = grid.firstElementChild as HTMLElement | null
      setLanesShown(lanesThatFit((grid.clientHeight - (header?.offsetHeight ?? 0)) / weekCount))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [weekCount])
  const firstShown = weeks[0][0]
  const lastShown = weeks[weeks.length - 1][6]
  const month = date.slice(0, 7)
  const lanes = useMemo(
    () => assignLanes(items.filter((item) => item.start <= lastShown && item.end >= firstShown)),
    [items, firstShown, lastShown],
  )

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = keyTarget(event.key, event.shiftKey, date)
    if (!next) return
    event.preventDefault()
    onMove(next)
  }

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={monthLabel(date)}
      aria-describedby="calendar-keys"
      className="border-t border-[var(--cal-line)] xl:flex xl:min-h-0 xl:flex-1 xl:flex-col"
    >
      <div role="row" className="grid shrink-0 grid-cols-7">
        {WEEKDAY_SHORT.map((short, index) => (
          <div
            key={short}
            role="columnheader"
            aria-label={WEEKDAY_FULL[index]}
            className="border-r border-[var(--cal-line)] px-1 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-[var(--mute)] last:border-r-0 sm:px-2.5 sm:text-left sm:text-xs"
          >
            <span aria-hidden="true">{short}</span>
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} role="row" className="grid grid-cols-7 xl:min-h-0 xl:flex-1">
          {week.map((day) => {
            const inMonth = day.startsWith(month)
            const status = statusOf(day)
            const here = itemsOn(day, items)
            const bars = inMonth ? barsOn(day, items, lanes, lanesShown) : { slots: [], more: 0 }
            const selected = day === date
            const isToday = day === today
            const off = inMonth && (status.state === 'holiday' || status.state === 'closed')
            const tag = cellTag(status, inMonth)
            // Layers, deepest first: days outside the month and the weekly off sit back, working days are the panel,
            // a day off the team has a rose wash, and the selected day is lifted and outlined.
            const tint = !inMonth
              ? 'bg-[var(--cal-canvas)]'
              : selected
                ? 'bg-[var(--cal-select)] shadow-[inset_0_0_0_1px_var(--cal-select-line)]'
                : off
                  ? 'bg-[var(--cal-off)]'
                  : status.state === 'weekly-off'
                    ? 'bg-[var(--cal-canvas)]'
                    : 'bg-[var(--cal-panel)]'
            const titles = inMonth ? here.map((item) => item.title) : []
            const label = [
              longDay(day),
              isToday ? 'today' : '',
              inMonth && status.state === 'weekly-off' ? 'weekly off' : '',
              inMonth && status.state === 'half-day' ? 'half day' : '',
              ...titles,
            ]
              .filter(Boolean)
              .join(', ')
            const dayNumber = Number(day.slice(8))
            return (
              <div key={day} role="gridcell" aria-selected={selected} className="flex min-w-0 xl:min-h-0">
                <button
                  type="button"
                  data-date={day}
                  tabIndex={selected ? 0 : -1}
                  aria-label={label}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => onSelect(day)}
                  onKeyDown={onKeyDown}
                  className={`flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-stretch gap-1 border-r border-t border-[var(--cal-line)] p-1 text-left text-[var(--text)] last:border-r-0 hover:bg-[var(--cal-hover)] focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-[var(--g1)] sm:min-h-28 sm:p-1.5 xl:min-h-0 xl:overflow-hidden ${tint}`}
                >
                  <span className="flex items-center justify-between gap-1">
                    {/* Today is the accent ring and dot on the number. The selected day is the lifted, outlined cell. */}
                    <span
                      className={`relative grid h-6 min-w-6 place-items-center rounded-full px-1 text-[13px] font-bold ${
                        isToday
                          ? 'text-[var(--text-heading)] ring-2 ring-inset ring-[var(--g1)]'
                          : inMonth
                            ? ''
                            : 'text-[var(--mute)]'
                      }`}
                    >
                      {isToday && (
                        <span
                          aria-hidden="true"
                          className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[var(--g1)] ring-2 ring-[var(--cal-panel)]"
                        />
                      )}
                      {dayNumber === 1 && !inMonth
                        ? `${MONTH_NAMES[Number(day.slice(5, 7)) - 1].slice(0, 3)} 1`
                        : dayNumber}
                    </span>
                    {tag && (
                      <span className="hidden text-[11px] font-bold text-[var(--cal-mute)] sm:inline">{tag}</span>
                    )}
                  </span>

                  {/* Wider screens: the bars, each keeping its row across the days. */}
                  <span className="hidden flex-col gap-1 sm:flex">
                    {bars.slots.map((part, lane) =>
                      part ? (
                        <Bar key={part.item.key} part={part} />
                      ) : (
                        <span
                          key={`gap-${lane}`}
                          aria-hidden="true"
                          className="shrink-0"
                          style={{ height: BAR_HEIGHT }}
                        />
                      ),
                    )}
                    {bars.more > 0 && (
                      <span className="pl-1.5 text-[11.5px] font-bold text-[var(--cal-mute)]">+{bars.more} more</span>
                    )}
                  </span>
                  {/* Phones: a shape for each kind of entry; tap the day for the names. */}
                  {inMonth && here.length > 0 && (
                    <span aria-hidden="true" className="flex flex-wrap items-center gap-1 px-0.5 sm:hidden">
                      {[...new Set(here.map((item) => item.kind))].map((kind) => (
                        <KindShape key={kind} kind={kind} size={9} />
                      ))}
                      {here.length > 1 && (
                        <span className="text-[10px] font-bold text-[var(--cal-mute)]">{here.length}</span>
                      )}
                    </span>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
