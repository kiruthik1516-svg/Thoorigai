/**
 * The team's working days, as the daily updates pages need them: which days the team does not work, and who is
 * on leave. It comes from get_working_calendar() and is plain data so a server page can hand it to client components.
 *
 * The rule itself lives in the database (public.is_working_day) and, for drawing the calendar, in off-days.ts.
 * Sunday stays off here even when this data is empty (the academy's weekly off); every Saturday is a working day.
 */

/** Why the team does not work a day. */
export type OffDay = {
  reason: 'weekly-off' | 'holiday' | 'closed'
  /** The name of the holiday or closure; null for a weekly off. */
  title: string | null
}

export type WorkingCalendar = {
  /** The days off in the range asked for, by date (YYYY-MM-DD). */
  offDays: Record<string, OffDay>
  /** The people on leave on the calendar, by date: their user ids. */
  leave: Record<string, string[]>
}

/** What to use when the calendar could not be read: only Sunday is off, and nobody is on leave. */
export const NO_WORKING_CALENDAR: WorkingCalendar = { offDays: {}, leave: {} }

/** The reason the team is off on a date, if it is. */
export function offDayOn(working: WorkingCalendar, date: string): OffDay | null {
  return working.offDays[date] ?? null
}

/** Who is on leave on a date, according to the calendar. */
export function leaveOn(working: WorkingCalendar, date: string): readonly string[] {
  return working.leave[date] ?? []
}

/** "Holiday", "Office closed" or "Day off", for a tile or a column heading. */
export function offDayLabel(off: OffDay): string {
  if (off.reason === 'holiday') return 'Holiday'
  if (off.reason === 'closed') return 'Office closed'
  return 'Day off'
}
