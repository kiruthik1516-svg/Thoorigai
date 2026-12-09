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
): string | null {
  if (!startDate || !isIsoDate(startDate) || !Number.isInteger(amount) || amount < 1 || amount > 1000) return null
  if (unit === 'days') return addDaysIso(startDate, amount)
  if (unit === 'weeks') return addDaysIso(startDate, amount * 7)
  return addMonthsIso(startDate, amount)
}

/** The day a batch ends when it starts on `startDate` and the course runs for `duration`; null when either is unknown. */
export function batchEndDate(startDate: string | null | undefined, duration: string | null | undefined): string | null {
  if (!startDate || !isIsoDate(startDate)) return null
  return endOf(startDate, parseCourseDuration(duration))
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
): BatchSchedule | null {
  if (!startDate || !isIsoDate(startDate) || !isIsoDate(today)) return null
  const parsed = parseCourseDuration(duration)
  const computedEnd = endOf(startDate, parsed)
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

function endOf(startDate: string, parsed: ReturnType<typeof parseCourseDuration>): string | null {
  if (!parsed) return null
  if (parsed.unit === 'weeks') return addDaysIso(startDate, Math.round(parsed.amount * 7))
  const wholeMonths = Math.trunc(parsed.amount)
  const partDays = Math.round((parsed.amount - wholeMonths) * 30)
  return addDaysIso(addMonthsIso(startDate, wholeMonths), partDays)
}
