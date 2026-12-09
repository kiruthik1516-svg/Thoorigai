import { addDaysIso } from '@/lib/dates'

/**
 * One definition of attendance for every screen, matching the attendance_summary views:
 * Present and Late count as attended; Exempt (and the older Excused) sessions are left out of
 * the percentage entirely.
 */
export const LOW_ATTENDANCE_PERCENT = 75

export function isExemptStatus(status: string | null | undefined): boolean {
  return status === 'Exempt' || status === 'Excused'
}

export function isAttendedStatus(status: string | null | undefined): boolean {
  return status === 'Present' || status === 'Late'
}

export type AttendanceTally = { counted: number; attended: number }

export function tallyAttendance(statuses: Iterable<string | null | undefined>): AttendanceTally {
  let counted = 0
  let attended = 0
  for (const status of statuses) {
    if (isExemptStatus(status)) continue
    counted += 1
    if (isAttendedStatus(status)) attended += 1
  }
  return { counted, attended }
}

/** Whole-number percentage, or null when no session counts yet. */
export function attendancePercent({ counted, attended }: AttendanceTally): number | null {
  return counted > 0 ? Math.round((attended / counted) * 100) : null
}

export function isLowAttendance(tally: AttendanceTally): boolean {
  const percent = attendancePercent(tally)
  return percent !== null && percent < LOW_ATTENDANCE_PERCENT
}

/** Day of the week for a YYYY-MM-DD date: 0 = Sunday … 6 = Saturday. */
export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00.000Z`).getUTCDay()
}

/**
 * The next (direction 1) or previous (-1) class day. Classes run Monday to Saturday, so stepping skips Sundays.
 * The date picker still accepts a Sunday for the odd weekend class.
 */
export function shiftClassDay(isoDate: string, direction: 1 | -1): string {
  let next = addDaysIso(isoDate, direction)
  if (weekdayOf(next) === 0) next = addDaysIso(next, direction)
  return next
}

/** How many sessions in a row, counting back from the latest, the student was absent. Exempt sessions are skipped. */
export function absenceStreak(statusesNewestFirst: Iterable<string | null | undefined>): number {
  let streak = 0
  for (const status of statusesNewestFirst) {
    if (isExemptStatus(status)) continue
    if (status !== 'Absent') break
    streak += 1
  }
  return streak
}

export type AttendanceTrend = { direction: 'up' | 'down' | 'flat'; points: number }

/** Change in attendance percentage between two periods; null unless both have at least `minSessions` counted sessions. */
export function attendanceTrend(
  recent: AttendanceTally,
  previous: AttendanceTally,
  minSessions = 3,
): AttendanceTrend | null {
  if (recent.counted < minSessions || previous.counted < minSessions) return null
  const points = Math.round((recent.attended / recent.counted - previous.attended / previous.counted) * 100)
  return { direction: points > 2 ? 'up' : points < -2 ? 'down' : 'flat', points }
}
