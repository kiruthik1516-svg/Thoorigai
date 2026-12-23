import { addDaysIso, isIsoDate } from '@/lib/dates'

/** A course length such as "6 Months", "1.5 Months", "12 weeks" or "1 Month"; null when it cannot be read. */
export function parseCourseDuration(
  text: string | null | undefined,
): { amount: number; unit: 'months' | 'weeks' } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(month|months|mo|week|weeks|wk|wks)\b/i.exec(text ?? '')
  if (!match) return null
  const amount = Number(match[1])
  if (!(amount > 0)) return null
  return { amount, unit: match[2].toLowerCase().startsWith('m') ? 'months' : 'weeks' }
}

/** Adds calendar months to a YYYY-MM-DD date, keeping the day (or the month's last day when it is shorter). */
function addMonthsIso(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target.toISOString().slice(0, 10)
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000)
}

/** Weekdays as the database stores them (ISO: 1 = Monday … 7 = Sunday). */
export type ClassDays = number[]

/** Courses meet Monday to Friday unless the student is set up otherwise. */
export const DEFAULT_CLASS_DAYS: ClassDays = [1, 2, 3, 4, 5]

/** Monday to Saturday: the usual schedule for internships that also meet on Saturdays. */
export const SIX_DAY_CLASS_DAYS: ClassDays = [1, 2, 3, 4, 5, 6]

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A clean class-day list: unique weekday numbers 1–7 in order; the default when nothing valid is given. */
export function normalizeClassDays(days: readonly number[] | null | undefined): ClassDays {
  const clean = [...new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
  return clean.length > 0 ? clean : [...DEFAULT_CLASS_DAYS]
}

/** "Mon–Fri", "Mon–Sat", "Mon, Wed, Fri": how a schedule reads to people. */
export function formatClassDays(days: readonly number[] | null | undefined): string {
  const list = normalizeClassDays(days)
  if (list.length === 7) return 'Every day'
  const consecutive = list.length > 2 && list.every((d, i) => i === 0 || d === list[i - 1] + 1)
  if (consecutive) return `${WEEKDAY_NAMES[list[0] - 1]}–${WEEKDAY_NAMES[list[list.length - 1] - 1]}`
  return list.map((d) => WEEKDAY_NAMES[d - 1]).join(', ')
}

const FULL_WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** "Saturday": the full weekday of a YYYY-MM-DD date; empty when the date is not valid. */
export function fullWeekdayName(isoDate: string): string {
  return isIsoDate(isoDate) ? FULL_WEEKDAY_NAMES[isoWeekday(isoDate) - 1] : ''
}

/** "Fri", "Sat": the weekday of a YYYY-MM-DD date. */
export function weekdayName(isoDate: string): string {
  return WEEKDAY_NAMES[isoWeekday(isoDate) - 1]
}

function isoWeekday(isoDate: string): number {
  const day = new Date(`${isoDate}T00:00:00.000Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/** True when the student attends on that date's weekday; a missing schedule means every day. */
export function isClassDay(isoDate: string, classDays: readonly number[] | null | undefined): boolean {
  if (!classDays || classDays.length === 0 || !isIsoDate(isoDate)) return true
  return classDays.includes(isoWeekday(isoDate))
}

/** Days student classes are closed on the calendar (a holiday or closure that closes classes), as YYYY-MM-DD dates. */
export type ClosedDays = ReadonlySet<string>

/** The same steps the database takes (batch_end_for): more than the longest closure plus a week, so it always ends on a real day. */
const MOST_STEPS_BACK = 400

/** A set of closed days from a list of dates; empty when none are known. */
export function closedDaysOf(dates: readonly string[] | null | undefined): ClosedDays {
  return new Set(dates ?? [])
}

/**
 * Moves an end date back to the last day the batch meets on or before it, never earlier than the start: a class day
 * that is not closed on the calendar. No class days means every weekday counts, but a closed day still does not.
 * The database does the same when it works out an automatic end date (batch_end_for), so the two agree.
 */
export function lastClassDayOnOrBefore(
  endDate: string,
  startDate: string,
  classDays: readonly number[] | null | undefined,
  closedDays?: ClosedDays | null,
): string {
  const hasClassDays = Boolean(classDays && classDays.length > 0)
  if (!hasClassDays && !closedDays?.size) return endDate
  let day = endDate
  for (let step = 0; step < MOST_STEPS_BACK && day > startDate; step += 1) {
    const offWeekday = hasClassDays && !(classDays as readonly number[]).includes(isoWeekday(day))
    if (!offWeekday && !closedDays?.has(day)) break
    day = addDaysIso(day, -1)
  }
  return day
}

/** Days after its end date that a batch still counts as current (late joiners, last-week catch-ups, certificate work). */
export const BATCH_GRACE_DAYS = 7

/** Batches whose end date is before this day have ended for good: the end date plus the grace period is behind us. */
export function endedBefore(today: string): string {
  return addDaysIso(today, -BATCH_GRACE_DAYS)
}

/** True once a batch is past its end date and the grace period. A batch without an end date never ends. */
export function isBatchEnded(endDate: string | null | undefined, today: string): boolean {
  return Boolean(endDate) && (endDate as string) < endedBefore(today)
}

export type CustomLengthUnit = 'days' | 'weeks' | 'months'

/** The day a batch of a custom length ends: `amount` days, weeks or whole months after the start; null when it cannot be worked out. */
export function customBatchEnd(
  startDate: string | null | undefined,
  amount: number,
  unit: CustomLengthUnit,
  classDays?: readonly number[] | null,
  closedDays?: ClosedDays | null,
): string | null {
  if (!startDate || !isIsoDate(startDate) || !Number.isInteger(amount) || amount < 1 || amount > 1000) return null
  const calendarEnd =
    unit === 'days'
      ? addDaysIso(startDate, amount)
      : unit === 'weeks'
        ? addDaysIso(startDate, amount * 7)
        : addMonthsIso(startDate, amount)
  return lastClassDayOnOrBefore(calendarEnd, startDate, classDays, closedDays)
}

/**
 * The day a batch ends when it starts on `startDate` and the course runs for `duration`; null when either is unknown.
 * With `classDays` the calendar end moves back to the last class day (a Sunday end becomes Friday on a Monday–Friday course),
 * and with `closedDays` it also skips the days the calendar closes classes (a Friday holiday makes it Thursday).
 */
export function batchEndDate(
  startDate: string | null | undefined,
  duration: string | null | undefined,
  classDays?: readonly number[] | null,
  closedDays?: ClosedDays | null,
): string | null {
  if (!startDate || !isIsoDate(startDate)) return null
  return endOf(startDate, parseCourseDuration(duration), classDays, closedDays)
}

export type BatchSchedule = {
  startDate: string
  /** The day the course ends, or null when its duration is not known. */
  endDate: string | null
  state: 'upcoming' | 'running' | 'ended'
  /** 0–100 of the course elapsed; null without a duration. */
  percent: number | null
  /** Days until the end (running) or until the start (upcoming). */
  daysLeft: number | null
  /** "Month 3 of 6", "Week 2 of 12", "Starts in 5 days", "Ended 12 days ago" or "Running". */
  label: string
}

/**
 * Where a batch is today: its end date from the course duration and how far along it is.
 * Whole months and weeks count by calendar (Month 1 starts on the start date); a part month such as 1.5 counts in weeks.
 * `storedEnd` is the end date saved on the student; it wins over the course length (an admin may have set it by hand).
 */
export function batchSchedule(
  startDate: string | null | undefined,
  duration: string | null | undefined,
  today: string,
  storedEnd?: string | null,
  classDays?: readonly number[] | null,
  closedDays?: ClosedDays | null,
): BatchSchedule | null {
  if (!startDate || !isIsoDate(startDate) || !isIsoDate(today)) return null
  const parsed = parseCourseDuration(duration)
  const computedEnd = endOf(startDate, parsed, classDays, closedDays)
  const knownEnd = storedEnd && isIsoDate(storedEnd) && storedEnd >= startDate ? storedEnd : computedEnd

  if (today < startDate) {
    const days = daysBetween(today, startDate)
    return {
      startDate,
      endDate: knownEnd,
      state: 'upcoming',
      percent: 0,
      daysLeft: days,
      label: days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`,
    }
  }
  if (!knownEnd) {
    return { startDate, endDate: null, state: 'running', percent: null, daysLeft: null, label: 'Running' }
  }

  const endDate = knownEnd
  const total = Math.max(1, daysBetween(startDate, endDate))
  const elapsed = daysBetween(startDate, today)
  if (today >= endDate) {
    const over = daysBetween(endDate, today)
    return {
      startDate,
      endDate,
      state: 'ended',
      percent: 100,
      daysLeft: 0,
      label: over === 0 ? 'Ends today' : `Ended ${over} ${over === 1 ? 'day' : 'days'} ago`,
    }
  }
  const percent = Math.min(99, Math.round((elapsed / total) * 100))
  const daysLeft = daysBetween(today, endDate)
  let label: string
  if (parsed && endDate === computedEnd && parsed.unit === 'months' && Number.isInteger(parsed.amount)) {
    let month = 1
    while (month < parsed.amount && addMonthsIso(startDate, month) <= today) month += 1
    label = `Month ${month} of ${parsed.amount}`
  } else {
    const weeks = Math.max(1, Math.round(total / 7))
    label = `Week ${Math.min(weeks, Math.floor(elapsed / 7) + 1)} of ${weeks}`
  }
  return { startDate, endDate, state: 'running', percent, daysLeft, label }
}

function endOf(
  startDate: string,
  parsed: ReturnType<typeof parseCourseDuration>,
  classDays?: readonly number[] | null,
  closedDays?: ClosedDays | null,
): string | null {
  if (!parsed) return null
  let calendarEnd: string
  if (parsed.unit === 'weeks') {
    calendarEnd = addDaysIso(startDate, Math.round(parsed.amount * 7))
  } else {
    const wholeMonths = Math.trunc(parsed.amount)
    const partDays = Math.round((parsed.amount - wholeMonths) * 30)
    calendarEnd = addDaysIso(addMonthsIso(startDate, wholeMonths), partDays)
  }
  return lastClassDayOnOrBefore(calendarEnd, startDate, classDays, closedDays)
}
