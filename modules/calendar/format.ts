import { addDaysIso } from '@/lib/dates'
import { isoWeekday } from './off-days'
import type { CalendarItem } from './types'

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

/** Monday first, as the grid is. */
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

const month0 = (date: string) => Number(date.slice(5, 7)) - 1
const dayNumber = (date: string) => Number(date.slice(8, 10))

/** "December 2026". */
export function monthLabel(date: string): string {
  return `${MONTH_NAMES[month0(date)]} ${date.slice(0, 4)}`
}

/** "Wednesday, 23 December". */
export function longDay(date: string): string {
  return `${WEEKDAY_FULL[isoWeekday(date) - 1]}, ${dayNumber(date)} ${MONTH_NAMES[month0(date)]}`
}

/** "23 Dec". */
export function shortDay(date: string): string {
  return `${dayNumber(date)} ${MONTH_NAMES[month0(date)].slice(0, 3)}`
}

/** "21–27 Dec 2026" for the Monday-to-Sunday week holding a date; the month or the year is repeated where the week crosses it. */
export function weekLabel(date: string): string {
  const start = addDaysIso(date, -(isoWeekday(date) - 1))
  const end = addDaysIso(start, 6)
  if (start.slice(0, 4) !== end.slice(0, 4))
    return `${shortDay(start)} ${start.slice(0, 4)} – ${shortDay(end)} ${end.slice(0, 4)}`
  if (start.slice(0, 7) !== end.slice(0, 7)) return `${shortDay(start)} – ${shortDay(end)} ${end.slice(0, 4)}`
  return `${dayNumber(start)}–${dayNumber(end)} ${MONTH_NAMES[month0(end)].slice(0, 3)} ${end.slice(0, 4)}`
}

/** "28–31 Dec" for a run of days, "" for one day. */
export function rangeText(item: Pick<CalendarItem, 'start' | 'end'>): string {
  if (item.end === item.start) return ''
  if (item.start.slice(0, 7) === item.end.slice(0, 7)) {
    return `${dayNumber(item.start)}–${dayNumber(item.end)} ${MONTH_NAMES[month0(item.end)].slice(0, 3)}`
  }
  return `${shortDay(item.start)} – ${shortDay(item.end)}`
}

/** "today", "tomorrow", "in 12 days" for a date on or after today. */
export function inDays(date: string, today: string): string {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (days <= 0) return 'today'
  return days === 1 ? 'tomorrow' : `in ${days} days`
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}
