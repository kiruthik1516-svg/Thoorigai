import { addDaysIso } from '@/lib/dates'
import type { CalendarEvent, WeeklyOffRule } from './types'

/** What the academy has always done, and what the database starts with: Sunday, every week. */
export const DEFAULT_WEEKLY_OFF: readonly WeeklyOffRule[] = [{ weekday: 7, weeks: null }]

/** ISO weekday of a YYYY-MM-DD date: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/** Which occurrence of its weekday a date is in its month: the 1st to 7th is the first, the 8th to 14th the second... */
export function weekdayOccurrence(date: string): number {
  return Math.ceil(Number(date.slice(8, 10)) / 7)
}

/** True when the academy never works that day of the week (Sunday, and any Saturdays the settings name). */
export function isWeeklyOff(date: string, rules: readonly WeeklyOffRule[] = DEFAULT_WEEKLY_OFF): boolean {
  const weekday = isoWeekday(date)
  const nth = weekdayOccurrence(date)
  return rules.some((rule) => rule.weekday === weekday && (rule.weeks === null || rule.weeks.includes(nth)))
}

type DayEvent = Pick<CalendarEvent, 'kind' | 'startDate' | 'endDate' | 'halfDay'>

const covers = (event: DayEvent, date: string) => event.startDate <= date && date <= event.endDate

/** A whole-day holiday or closure on this date, if there is one. A half day is still a working day. */
export function closingEvent<T extends DayEvent>(date: string, events: readonly T[]): T | undefined {
  return events.find(
    (event) => (event.kind === 'holiday' || event.kind === 'closed') && !event.halfDay && covers(event, date),
  )
}

export type DayStatus =
  | { state: 'working' }
  | { state: 'weekly-off' }
  | { state: 'holiday' | 'closed'; event: CalendarEvent }
  | { state: 'half-day'; event: CalendarEvent }

/**
 * Whether the team works on a day. One rule, used by the calendar, the week grids and (soon) reminders and
 * attendance: weekly off, then a whole-day holiday or closure, then a half day, else a working day.
 */
export function dayStatus(date: string, rules: readonly WeeklyOffRule[], events: readonly CalendarEvent[]): DayStatus {
  const closing = closingEvent(date, events)
  if (closing) return { state: closing.kind === 'holiday' ? 'holiday' : 'closed', event: closing }
  if (isWeeklyOff(date, rules)) return { state: 'weekly-off' }
  const half = events.find(
    (event) => (event.kind === 'holiday' || event.kind === 'closed') && event.halfDay && covers(event, date),
  )
  if (half) return { state: 'half-day', event: half }
  return { state: 'working' }
}

/** True when the team does not work this day (weekly off, holiday or closure). Half days are working days. */
export function isDayOff(date: string, rules: readonly WeeklyOffRule[], events: readonly CalendarEvent[]): boolean {
  const { state } = dayStatus(date, rules, events)
  return state === 'weekly-off' || state === 'holiday' || state === 'closed'
}

/** Working days from `from` to `to`, both included. */
export function workingDaysBetween(
  from: string,
  to: string,
  rules: readonly WeeklyOffRule[],
  events: readonly CalendarEvent[],
): number {
  let count = 0
  for (let date = from; date <= to; date = addDaysIso(date, 1)) {
    if (!isDayOff(date, rules, events)) count += 1
  }
  return count
}
