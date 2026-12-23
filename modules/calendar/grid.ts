import { addDaysIso } from '@/lib/dates'
import { KIND_ORDER } from './kinds'
import { isoWeekday } from './off-days'
import type { CalendarItem, CalendarItemKind } from './types'

// Pure date and layout maths for the month, agenda and year views. Dates are YYYY-MM-DD strings throughout, so
// nothing here depends on the time zone of the server or the browser.

export const daysInMonth = (year: number, month1: number): number => new Date(Date.UTC(year, month1, 0)).getUTCDate()

const pad = (n: number) => String(n).padStart(2, '0')
export const isoOf = (year: number, month1: number, day: number): string => `${year}-${pad(month1)}-${pad(day)}`

/** The first of the month a date is in. */
export const monthStart = (date: string): string => `${date.slice(0, 7)}-01`

/** Moves a date by whole months, keeping the day when the month is long enough and the last day when it is not. */
export function shiftMonth(date: string, step: number): string {
  const year = Number(date.slice(0, 4))
  const month0 = Number(date.slice(5, 7)) - 1 + step
  const target = new Date(Date.UTC(year, month0, 1))
  const y = target.getUTCFullYear()
  const m = target.getUTCMonth() + 1
  return isoOf(y, m, Math.min(Number(date.slice(8, 10)), daysInMonth(y, m)))
}

/** The Monday on or before a date. */
export const weekStart = (date: string): string => addDaysIso(date, -(isoWeekday(date) - 1))

/** The seven dates, Monday to Sunday, of the week holding a date. */
export const weekDays = (date: string): string[] => {
  const first = weekStart(date)
  return Array.from({ length: 7 }, (_, i) => addDaysIso(first, i))
}

/** Whole weeks (Monday to Sunday, 7 dates each) that cover the month holding `date`. */
export function monthGrid(date: string): string[][] {
  const first = monthStart(date)
  const start = weekStart(first)
  const last = isoOf(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)),
    daysInMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7))),
  )
  const weeks: string[][] = []
  for (let cursor = start; cursor <= last; cursor = addDaysIso(cursor, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDaysIso(cursor, i)))
  }
  return weeks
}

/**
 * Where a key press moves the focus in the day grid (the W3C date grid pattern): arrows by a day or a week, Home and
 * End to the ends of the week, Page Up and Page Down by a month, with Shift by a year. Null for any other key.
 */
export function keyTarget(key: string, shift: boolean, date: string): string | null {
  switch (key) {
    case 'ArrowLeft':
      return addDaysIso(date, -1)
    case 'ArrowRight':
      return addDaysIso(date, 1)
    case 'ArrowUp':
      return addDaysIso(date, -7)
    case 'ArrowDown':
      return addDaysIso(date, 7)
    case 'Home':
      return weekStart(date)
    case 'End':
      return addDaysIso(weekStart(date), 6)
    case 'PageUp':
      return shiftMonth(date, shift ? -12 : -1)
    case 'PageDown':
      return shiftMonth(date, shift ? 12 : 1)
    default:
      return null
  }
}

/**
 * The same keys on the week view, where a page is a week and not a month: Page Up and Page Down move a week, and with
 * Shift a month. The arrows and Home and End are the month's. Null for any other key.
 */
export function weekKeyTarget(key: string, shift: boolean, date: string): string | null {
  if (key === 'PageUp') return shift ? shiftMonth(date, -1) : addDaysIso(date, -7)
  if (key === 'PageDown') return shift ? shiftMonth(date, 1) : addDaysIso(date, 7)
  return keyTarget(key, shift, date)
}

const kindRank = (kind: CalendarItemKind) => KIND_ORDER.indexOf(kind)

const byDisplayOrder = (a: CalendarItem, b: CalendarItem) =>
  a.start.localeCompare(b.start) ||
  kindRank(a.kind) - kindRank(b.kind) ||
  b.end.localeCompare(a.end) ||
  a.title.localeCompare(b.title) ||
  a.key.localeCompare(b.key)

/** Everything on a date, the things that stop the day first. */
export function itemsOn(date: string, items: readonly CalendarItem[]): CalendarItem[] {
  return items
    .filter((item) => item.start <= date && date <= item.end)
    .sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
}

/**
 * The days of a month that start something, for the agenda: each item once, on the day it starts (or on the 1st when
 * it began in an earlier month), so a week of leave is one line and not seven.
 */
export function agendaDays(date: string, items: readonly CalendarItem[]): { day: string; rows: CalendarItem[] }[] {
  const first = monthStart(date)
  const last = isoOf(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)),
    daysInMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7))),
  )
  const byDay = new Map<string, CalendarItem[]>()
  for (const item of items) {
    if (item.end < first || item.start > last) continue
    const day = item.start < first ? first : item.start
    byDay.set(day, [...(byDay.get(day) ?? []), item])
  }
  return [...byDay.keys()].sort().map((day) => ({
    day,
    rows: [...(byDay.get(day) ?? [])].sort(
      (a, b) => kindRank(a.kind) - kindRank(b.kind) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key),
    ),
  }))
}

/**
 * A row ("lane") for each item, so a multi-day bar keeps the same row on every day it crosses and bars line up
 * across the week. First fit, longest and most important first.
 */
export function assignLanes(items: readonly CalendarItem[]): Map<string, number> {
  const lanes: CalendarItem[][] = []
  const laneOf = new Map<string, number>()
  for (const item of [...items].sort(byDisplayOrder)) {
    let lane = 0
    while (lanes[lane]?.some((other) => !(other.end < item.start || other.start > item.end))) lane += 1
    ;(lanes[lane] ??= []).push(item)
    laneOf.set(item.key, lane)
  }
  return laneOf
}

/** One slice of an item on one day. */
export type BarPart = {
  item: CalendarItem
  /** The text and shape show only on the first day, the first day of a week row and the first of the month. */
  label: boolean
  joinsLeft: boolean
  joinsRight: boolean
}

export type DayBars = {
  /** One entry per lane, up to the last used one: a bar or null for an empty row (keeps bars aligned). */
  slots: (BarPart | null)[]
  /** How many items sit in rows below the ones shown. */
  more: number
}

/** What a month cell draws for a date: bars in their lanes, and how many more are hidden below. */
export function barsOn(
  date: string,
  items: readonly CalendarItem[],
  laneOf: ReadonlyMap<string, number>,
  shownLanes = 3,
): DayBars {
  const weekday = isoWeekday(date)
  const here = items.filter((item) => item.start <= date && date <= item.end)
  const slots: (BarPart | null)[] = Array.from({ length: shownLanes }, () => null)
  let more = 0
  for (const item of here) {
    const lane = laneOf.get(item.key) ?? 0
    if (lane >= shownLanes) {
      more += 1
      continue
    }
    slots[lane] = {
      item,
      label: item.start === date || weekday === 1 || date.endsWith('-01'),
      joinsLeft: item.start < date && weekday !== 1,
      joinsRight: item.end > date && weekday !== 7,
    }
  }
  let last = slots.length - 1
  while (last >= 0 && slots[last] === null) last -= 1
  return { slots: slots.slice(0, last + 1), more }
}

/** The twelve months of a year, for the year view: leading blanks so the 1st lands on its weekday. */
export function yearMonths(year: number): { month: number; blanks: number; days: string[] }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1
    const first = isoOf(year, month, 1)
    return {
      month,
      blanks: isoWeekday(first) - 1,
      days: Array.from({ length: daysInMonth(year, month) }, (_, d) => isoOf(year, month, d + 1)),
    }
  })
}
