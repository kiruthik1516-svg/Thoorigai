import {
  absenceStreak,
  attendancePercent,
  attendanceTrend,
  isAttendedStatus,
  isExemptStatus,
  tallyAttendance,
  type AttendanceTrend,
} from '@/lib/attendance'
import { addDaysIso } from '@/lib/dates'

/** One attendance mark, flattened for reporting. */
export type AttendanceMark = {
  registerId: number
  studentName: string
  courseId: string
  courseName: string
  sessionDate: string
  status: string
}

export type StripDay = { date: string; status: string }

export type StudentInsight = {
  /** The latest sessions, oldest to newest, for the little dot strip. */
  strip: StripDay[]
  /** Absences in a row, counting back from the latest session. */
  streak: number
  /** Last 30 days against the 30 before; null without enough sessions in both. */
  trend: AttendanceTrend | null
  lastPresent: string | null
}

export const STRIP_LENGTH = 14
/** A student on this many absences in a row is flagged even when their overall rate is still fine. */
export const STREAK_ALERT = 3

export const insightKey = (courseId: string, registerId: number) => `${courseId}:${registerId}`

/** Per student and course: the recent strip, the absence streak and the 30-day trend. Marks may arrive in any order. */
export function buildInsights(marks: AttendanceMark[], today: string): Map<string, StudentInsight> {
  const grouped = new Map<string, AttendanceMark[]>()
  for (const mark of marks) {
    const key = insightKey(mark.courseId, mark.registerId)
    const list = grouped.get(key)
    if (list) list.push(mark)
    else grouped.set(key, [mark])
  }
  const recentFrom = addDaysIso(today, -29)
  const previousFrom = addDaysIso(today, -59)
  const result = new Map<string, StudentInsight>()
  for (const [key, list] of grouped) {
    const newestFirst = [...list].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
    const recent = newestFirst.filter((m) => m.sessionDate >= recentFrom).map((m) => m.status)
    const previous = newestFirst
      .filter((m) => m.sessionDate >= previousFrom && m.sessionDate < recentFrom)
      .map((m) => m.status)
    result.set(key, {
      strip: newestFirst
        .slice(0, STRIP_LENGTH)
        .reverse()
        .map((m) => ({ date: m.sessionDate, status: m.status })),
      streak: absenceStreak(newestFirst.map((m) => m.status)),
      trend: attendanceTrend(tallyAttendance(recent), tallyAttendance(previous)),
      lastPresent: newestFirst.find((m) => isAttendedStatus(m.status))?.sessionDate ?? null,
    })
  }
  return result
}

export type SummaryRow = {
  courseId: string
  courseName: string
  registerId: number
  studentName: string
  sessions: number
  presentSessions: number
  percent: number
}

export type AtRiskStudent = SummaryRow & { streak: number; lastPresent: string | null; phone: string | null }

/** Fewer counted sessions than this is too little to call a rate "low". */
export const MIN_SESSIONS_FOR_RATE = 3

/** Students below the low-attendance line, or on a long absence streak, worst first. */
export function atRiskStudents(
  summary: SummaryRow[],
  insights: Map<string, StudentInsight>,
  phones: Map<number, string | null>,
  lowPercent: number,
  limit = 50,
): AtRiskStudent[] {
  const flagged: AtRiskStudent[] = []
  for (const row of summary) {
    const insight = insights.get(insightKey(row.courseId, row.registerId))
    const streak = insight?.streak ?? 0
    const low = row.sessions >= MIN_SESSIONS_FOR_RATE && row.percent < lowPercent
    if (!low && streak < STREAK_ALERT) continue
    flagged.push({
      ...row,
      streak,
      lastPresent: insight?.lastPresent ?? null,
      phone: phones.get(row.registerId) ?? null,
    })
  }
  return flagged
    .sort((a, b) => a.percent - b.percent || b.streak - a.streak || a.studentName.localeCompare(b.studentName))
    .slice(0, limit)
}

export type RegisterRow = {
  registerId: number
  name: string
  cells: Record<string, string>
  attended: number
  counted: number
  percent: number | null
}

export type MonthlyRegister = { month: string; dates: string[]; rows: RegisterRow[] }

/** Students down the side, class days across the top, for one month (YYYY-MM). Only days with a mark become columns. */
export function buildRegister(
  students: { registerId: number; name: string }[],
  marks: { registerId: number; sessionDate: string; status: string }[],
  month: string,
): MonthlyRegister {
  const inMonth = marks.filter((m) => m.sessionDate.startsWith(month))
  const dates = [...new Set(inMonth.map((m) => m.sessionDate))].sort()
  const byStudent = new Map<number, Record<string, string>>()
  for (const mark of inMonth) {
    const cells = byStudent.get(mark.registerId) ?? {}
    cells[mark.sessionDate] = mark.status
    byStudent.set(mark.registerId, cells)
  }
  const rows = students.map((student) => {
    const cells = byStudent.get(student.registerId) ?? {}
    const tally = tallyAttendance(Object.values(cells))
    return {
      registerId: student.registerId,
      name: student.name,
      cells,
      attended: tally.attended,
      counted: tally.counted,
      percent: attendancePercent(tally),
    }
  })
  return { month, dates, rows }
}

/** The one-letter mark printed in a register cell. */
export function registerLetter(status: string | undefined): string {
  if (!status) return ''
  if (isExemptStatus(status)) return 'E'
  if (status === 'Late') return 'L'
  return status === 'Present' ? 'P' : status === 'Absent' ? 'A' : '?'
}
