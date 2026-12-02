import { attendancePercent, isLowAttendance, tallyAttendance } from '@/lib/attendance'
import type { AssessmentReportItem, AttendanceReportItem } from '@/modules/reports/service'

/**
 * A student needs this many counted (non-exempt) sessions in the period before the watchlist
 * judges them, so one missed first class does not list someone at 0%.
 */
export const WATCHLIST_MIN_SESSIONS = 3

export type AcademicFilter = {
  /** Inclusive ISO dates (YYYY-MM-DD). */
  start: string
  end: string
  /** A course id, or 'all'. */
  courseId: string
}

/** Session and assessment dates are plain ISO dates, so string comparison is exact and time-zone free. */
function inRange(date: string, { start, end }: AcademicFilter): boolean {
  const day = date.slice(0, 10)
  return day >= start && day <= end
}

function inCourse(courseId: string, filter: AcademicFilter): boolean {
  return filter.courseId === 'all' || courseId === filter.courseId
}

export function filterAttendance(records: AttendanceReportItem[], filter: AcademicFilter): AttendanceReportItem[] {
  return records.filter((r) => inRange(r.sessionDate, filter) && inCourse(r.courseId, filter))
}

export function filterAssessments(records: AssessmentReportItem[], filter: AcademicFilter): AssessmentReportItem[] {
  return records.filter((a) => inRange(a.assessmentDate, filter) && inCourse(a.courseId, filter))
}

export type AttendanceSummary = {
  marks: number
  counted: number
  attended: number
  absent: number
  /** Whole-number %, or null when no session counts. */
  rate: number | null
  /** Distinct students with at least one mark. */
  studentsMarked: number
}

export function summarizeAttendance(records: AttendanceReportItem[]): AttendanceSummary {
  const tally = tallyAttendance(records.map((r) => r.status))
  return {
    marks: records.length,
    counted: tally.counted,
    attended: tally.attended,
    absent: records.filter((r) => r.status === 'Absent').length,
    rate: attendancePercent(tally),
    studentsMarked: new Set(records.map((r) => r.studentId)).size,
  }
}

export type AssessmentSummary = {
  tests: number
  /** Tests with no graded result yet. */
  ungradedTests: number
  graded: number
  passed: number
  /** Mean of every graded result as a % of its test's max score (so each submission weighs the same). */
  avgPercent: number | null
  passRate: number | null
}

export function summarizeAssessments(assessments: AssessmentReportItem[]): AssessmentSummary {
  let graded = 0
  let passed = 0
  let percentWeight = 0
  let percentTotal = 0
  for (const a of assessments) {
    graded += a.resultsCount
    passed += a.passCount
    if (a.avgPercent !== null) {
      percentTotal += a.avgPercent * a.resultsCount
      percentWeight += a.resultsCount
    }
  }
  return {
    tests: assessments.length,
    ungradedTests: assessments.filter((a) => a.resultsCount === 0).length,
    graded,
    passed,
    avgPercent: percentWeight > 0 ? Math.round(percentTotal / percentWeight) : null,
    passRate: graded > 0 ? Math.round((passed / graded) * 100) : null,
  }
}

export type WatchlistEntry = {
  studentId: string
  name: string
  registerId: number
  courseId: string
  course: string
  counted: number
  attended: number
  rate: number
}

/**
 * Students below the attendance threshold, per course, over the records given (already filtered
 * to the period and course). Students with fewer than `minSessions` counted sessions are left out.
 */
export function attendanceWatchlist(
  records: AttendanceReportItem[],
  minSessions = WATCHLIST_MIN_SESSIONS,
): WatchlistEntry[] {
  const byStudentCourse = new Map<string, WatchlistEntry & { statuses: string[] }>()
  for (const r of records) {
    const key = `${r.studentId}|${r.courseId}`
    const entry = byStudentCourse.get(key) ?? {
      studentId: r.studentId,
      name: r.studentName,
      registerId: r.studentRegisterId,
      courseId: r.courseId,
      course: r.courseName,
      counted: 0,
      attended: 0,
      rate: 0,
      statuses: [],
    }
    entry.statuses.push(r.status)
    byStudentCourse.set(key, entry)
  }

  const list: WatchlistEntry[] = []
  for (const { statuses, ...entry } of byStudentCourse.values()) {
    const tally = tallyAttendance(statuses)
    if (tally.counted < minSessions || !isLowAttendance(tally)) continue
    list.push({ ...entry, counted: tally.counted, attended: tally.attended, rate: attendancePercent(tally) ?? 0 })
  }
  return list.sort((a, b) => a.rate - b.rate || a.name.localeCompare(b.name))
}

/**
 * Courses for the course filter: the courses the viewer can see plus any that appear in the data,
 * so the list (and the selected course) stays put when the date range changes.
 */
export function academicCourses(
  attendance: AttendanceReportItem[],
  assessments: AssessmentReportItem[],
  known: readonly { id: string; name: string }[] = [],
): { id: string; name: string }[] {
  const names = new Map<string, string>()
  for (const c of known) names.set(c.id, c.name)
  for (const r of attendance) names.set(r.courseId, r.courseName)
  for (const a of assessments) names.set(a.courseId, a.courseName)
  return [...names.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

export function matchesStudent(term: string, name: string, registerId: number): boolean {
  const q = term.trim().toLowerCase()
  return !q || name.toLowerCase().includes(q) || String(registerId).includes(q)
}

export function matchesAssessment(term: string, title: string): boolean {
  const q = term.trim().toLowerCase()
  return !q || title.toLowerCase().includes(q)
}
