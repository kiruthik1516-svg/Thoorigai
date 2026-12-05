/** Returns the Indian financial year label (start year–end year) for an ISO date. */
export function financialYearFor(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(`${date}T00:00:00.000Z`) : date
  if (Number.isNaN(value.getTime())) throw new RangeError('Invalid date.')
  const year = value.getUTCFullYear()
  const startYear = value.getUTCMonth() < 3 || (value.getUTCMonth() === 2 && value.getUTCDate() <= 31) ? year - 1 : year
  return `${startYear}-${String(startYear + 1).slice(-2)}`
}

const INDIA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** YYYY-MM-DD of an instant on the academy's (India) calendar, wherever the code runs. */
export function isoDateInIndia(date: Date): string {
  return INDIA_DATE.format(date)
}

/** Today's date (YYYY-MM-DD) in India. Servers run on UTC, so `toISOString()` is a day behind until 05:30 IST. */
export function indiaToday(now: Date = new Date()): string {
  return isoDateInIndia(now)
}

/** The first of the current month through today, on the India calendar (the reports' default window). */
export function indiaMonthToDate(now: Date = new Date()): { start: string; end: string } {
  const end = indiaToday(now)
  return { start: `${end.slice(0, 8)}01`, end }
}

/** Adds whole days to a YYYY-MM-DD date without any time-zone shift. */
export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-31). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

type DateInput = Date | string | null | undefined

/** A Date for a timestamp, or for a YYYY-MM-DD calendar day (read as that day in India); null when unreadable. */
function toInstant(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null
  const date = value instanceof Date ? value : new Date(isIsoDate(value) ? `${value}T00:00:00+05:30` : value)
  return Number.isNaN(date.getTime()) ? null : date
}

const DISPLAY_DATE = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const DISPLAY_WEEKDAY = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' })
const DISPLAY_DATE_TIME = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/**
 * "4 Dec 2026" (or "Fri, 4 Dec 2026" with the weekday): how the app shows a date. Use this, not toLocaleDateString. Always on the India calendar, so the server (UTC) and the
 * browser render the same text; formatting in the runtime's own zone made them disagree (React error 418).
 */
export function formatIndiaDate(value: DateInput, options: { weekday?: boolean; fallback?: string } = {}): string {
  const date = toInstant(value)
  if (!date) return options.fallback ?? '—'
  const day = DISPLAY_DATE.format(date)
  // "Sat, 5 Dec 2026". (en-IN's own weekday form is "Sat, 5 Dec, 2026".)
  return options.weekday ? `${DISPLAY_WEEKDAY.format(date)}, ${day}` : day
}

/** "4 Dec 2026, 6:05 pm" in India time, the same on the server and in the browser. */
export function formatIndiaDateTime(value: DateInput, fallback = '—'): string {
  const date = toInstant(value)
  return date ? DISPLAY_DATE_TIME.format(date) : fallback
}
