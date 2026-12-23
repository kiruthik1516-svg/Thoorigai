import { isIsoDate } from '@/lib/dates'
import { isClassDay, normalizeClassDays } from '@/lib/batch-schedule'
import { isExemptStatus } from '@/lib/attendance'

/**
 * What one day of the attendance log sheet shows.
 * - present / late / absent / exempt: a recorded session (late counts as attended, exempt is left out of the totals);
 * - sunday / off: nothing is held that day (off = another weekly day off, shown as W: Saturday on a Monday–Friday batch);
 * - closed: a class day the calendar closes classes on (a holiday or closure), with no record: shown as H;
 * - none: a class day with no record; void: a day the month does not have (31 November).
 */
export type LogCellKind = 'present' | 'late' | 'absent' | 'exempt' | 'sunday' | 'off' | 'closed' | 'none' | 'void'

export type LogCell = { day: number; kind: LogCellKind }

export type LogMonth = {
  /** YYYY-MM */
  key: string
  /** "Nov 2026" */
  label: string
  /** Always 31 cells, so every month lines up under the same day numbers. */
  cells: LogCell[]
  /** Sessions attended (present and late) and missed in the month. */
  present: number
  absent: number
}

export type AttendanceLog = {
  months: LogMonth[]
  /** Sessions that count (present, late, absent). Exempt sessions are not working days. */
  workingDays: number
  present: number
  absent: number
  /** One decimal (88.9), or null while no session counts. */
  percent: number | null
  /** The cell kinds worth explaining in the legend, in a fixed order. */
  legend: LogCellKind[]
}

/** More than this many months is bad data (a mistyped year); the earliest months are dropped rather than printing hundreds of rows. */
const MAX_MONTHS = 36

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const LEGEND_ORDER: LogCellKind[] = ['present', 'late', 'absent', 'exempt', 'sunday', 'off', 'closed']

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function isSunday(year: number, month: number, day: number): boolean {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0
}

function cellForStatus(status: string): LogCellKind {
  if (status === 'Present') return 'present'
  if (status === 'Late') return 'late'
  if (status === 'Absent') return 'absent'
  if (isExemptStatus(status)) return 'exempt'
  return 'none'
}

/** "19/11/2026", the way the printed sheet writes dates; "—" when there is none. */
export function formatSlashDate(isoDate: string | null | undefined): string {
  if (!isoDate || !isIsoDate(isoDate)) return '—'
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

export function formatLogPercent(percent: number | null): string {
  return percent === null ? '—' : `${percent}%`
}

/**
 * The "Date of Completion" the sheet prints: the batch's last day, or the last day with a recorded session when that
 * is later. A student who kept attending past the scheduled end has not completed before a day they are marked
 * present, and the grid already shows those days. With no batch end date there is nothing to extend: it stays
 * unknown (null) rather than being guessed from the sessions so far, because the batch may still be running.
 */
export function completionDate(
  endDate: string | null | undefined,
  records: readonly { sessionDate: string }[],
): string | null {
  if (!endDate || !isIsoDate(endDate)) return null
  let last = endDate
  for (const record of records) {
    if (isIsoDate(record.sessionDate) && record.sessionDate > last) last = record.sessionDate
  }
  return last
}

/**
 * The attendance log sheet for one student: a row per calendar month from the batch start to the batch end
 * (widened to cover any session recorded outside them), a cell per day, and the totals under it.
 * Counts follow lib/attendance.ts, the one definition every screen uses.
 */
export function buildAttendanceLog(input: {
  records: readonly { sessionDate: string; status: string }[]
  /** The first day of the batch, YYYY-MM-DD. */
  startDate?: string | null
  /** The last day of the batch, YYYY-MM-DD. */
  endDate?: string | null
  /** The weekdays the student attends (1 = Monday … 7 = Sunday); Monday–Friday when not known. */
  classDays?: readonly number[] | null
  /**
   * The days the calendar closes student classes (YYYY-MM-DD). A class day on this list with no record shows as closed
   * (H) instead of blank. A day with a record keeps its record: a make-up class an admin marked was held, and counts.
   */
  closedDays?: ReadonlySet<string> | readonly string[] | null
  /** Today (YYYY-MM-DD): the month shown when there is nothing else to go by. */
  today: string
}): AttendanceLog {
  const classDays = normalizeClassDays(input.classDays)
  const closedDays = input.closedDays instanceof Set ? input.closedDays : new Set(input.closedDays ?? [])

  // One status per day. Records arrive newest first, so the first one seen is kept.
  const statusByDate = new Map<string, string>()
  for (const record of input.records) {
    if (isIsoDate(record.sessionDate) && !statusByDate.has(record.sessionDate)) {
      statusByDate.set(record.sessionDate, record.status)
    }
  }
  const recordedDates = [...statusByDate.keys()].sort()

  // The rows run from the earlier of the batch start and the first session to the later of the batch end and the
  // last session, so a session recorded outside the batch dates is still on the sheet.
  const known = (date: string | null | undefined): string[] => (date && isIsoDate(date) ? [date] : [])
  const starts = [...known(input.startDate), ...recordedDates.slice(0, 1)]
  const ends = [...known(input.endDate), ...recordedDates.slice(-1)]
  const first = starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : input.today
  const lastWanted = ends.length > 0 ? ends.reduce((a, b) => (a > b ? a : b)) : first
  const last = lastWanted < first ? first : lastWanted

  const lastYear = Number(last.slice(0, 4))
  const lastMonth = Number(last.slice(5, 7))
  let year = Number(first.slice(0, 4))
  let month = Number(first.slice(5, 7))
  // Keep the most recent MAX_MONTHS months if the range is absurdly long.
  const span = (lastYear - year) * 12 + (lastMonth - month) + 1
  if (span > MAX_MONTHS) {
    const skip = span - MAX_MONTHS
    const index = year * 12 + (month - 1) + skip
    year = Math.floor(index / 12)
    month = (index % 12) + 1
  }

  const months: LogMonth[] = []
  const seen = new Set<LogCellKind>()
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    const length = daysInMonth(year, month)
    const mm = String(month).padStart(2, '0')
    let present = 0
    let absent = 0
    const cells: LogCell[] = []
    for (let day = 1; day <= 31; day += 1) {
      if (day > length) {
        cells.push({ day, kind: 'void' })
        continue
      }
      const iso = `${year}-${mm}-${String(day).padStart(2, '0')}`
      const status = statusByDate.get(iso)
      let kind: LogCellKind
      if (status !== undefined) {
        kind = cellForStatus(status)
        if (kind === 'present' || kind === 'late') present += 1
        if (kind === 'absent') absent += 1
      } else if (!isClassDay(iso, classDays)) {
        kind = isSunday(year, month, day) ? 'sunday' : 'off'
      } else if (closedDays.has(iso)) {
        kind = 'closed'
      } else {
        kind = 'none'
      }
      seen.add(kind)
      cells.push({ day, kind })
    }
    months.push({ key: `${year}-${mm}`, label: `${MONTH_NAMES[month - 1]} ${year}`, cells, present, absent })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  // Totals add up the same cells the grid shows, so the two can never disagree. For recorded statuses this is
  // exactly lib/attendance.ts: present and late attended, absent missed, exempt not counted.
  const present = months.reduce((sum, m) => sum + m.present, 0)
  const absent = months.reduce((sum, m) => sum + m.absent, 0)
  const workingDays = present + absent

  return {
    months,
    workingDays,
    present,
    absent,
    percent: workingDays > 0 ? Math.round((present / workingDays) * 1000) / 10 : null,
    legend: LEGEND_ORDER.filter((kind) => kind === 'present' || kind === 'absent' || seen.has(kind)),
  }
}
