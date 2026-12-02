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

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export type CourseSummary = {
  courseId: string
  course: string
  /** Distinct students with an attendance mark in the course. */
  studentsMarked: number
  counted: number
  attended: number
  attendanceRate: number | null
  tests: number
  ungradedTests: number
  graded: number
  avgPercent: number | null
  passRate: number | null
  /** Students on the attendance watchlist for this course. */
  atRisk: number
}

/** One row per course with attendance or assessments in the records given, by course name. */
export function courseSummaries(
  attendance: AttendanceReportItem[],
  assessments: AssessmentReportItem[],
  minSessions = WATCHLIST_MIN_SESSIONS,
): CourseSummary[] {
  const names = new Map<string, string>()
  const attendanceByCourse = new Map<string, AttendanceReportItem[]>()
  const assessmentsByCourse = new Map<string, AssessmentReportItem[]>()
  for (const r of attendance) {
    names.set(r.courseId, r.courseName)
    pushTo(attendanceByCourse, r.courseId, r)
  }
  for (const a of assessments) {
    names.set(a.courseId, a.courseName)
    pushTo(assessmentsByCourse, a.courseId, a)
  }
  const atRisk = new Map<string, number>()
  for (const entry of attendanceWatchlist(attendance, minSessions)) {
    atRisk.set(entry.courseId, (atRisk.get(entry.courseId) ?? 0) + 1)
  }

  return [...names.entries()]
    .map(([courseId, course]) => {
      const att = summarizeAttendance(attendanceByCourse.get(courseId) ?? [])
      const ass = summarizeAssessments(assessmentsByCourse.get(courseId) ?? [])
      return {
        courseId,
        course,
        studentsMarked: att.studentsMarked,
        counted: att.counted,
        attended: att.attended,
        attendanceRate: att.rate,
        tests: ass.tests,
        ungradedTests: ass.ungradedTests,
        graded: ass.graded,
        avgPercent: ass.avgPercent,
        passRate: ass.passRate,
        atRisk: atRisk.get(courseId) ?? 0,
      }
    })
    .sort((a, b) => a.course.localeCompare(b.course))
}

export type TrendGranularity = 'day' | 'week' | 'month'

const DAY_MS = 86_400_000

/** Days a month or less are shown per day, up to about six months per week, longer per month. */
export function trendGranularity(start: string, end: string): TrendGranularity {
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1
  if (days <= 31) return 'day'
  if (days <= 183) return 'week'
  return 'month'
}

/** The bucket a session date falls in: the day itself, the Monday of its week, or the 1st of its month. */
function bucketStart(date: string, granularity: TrendGranularity): string {
  const day = date.slice(0, 10)
  if (granularity === 'day') return day
  if (granularity === 'month') return `${day.slice(0, 8)}01`
  const d = new Date(`${day}T00:00:00Z`)
  const sinceMonday = (d.getUTCDay() + 6) % 7
  return new Date(d.getTime() - sinceMonday * DAY_MS).toISOString().slice(0, 10)
}

function formatBucket(key: string, granularity: TrendGranularity): { label: string; fullLabel: string } {
  const d = new Date(`${key}T00:00:00Z`)
  const fmt = (options: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' })
  if (granularity === 'month') {
    return { label: fmt({ month: 'short', year: '2-digit' }), fullLabel: fmt({ month: 'long', year: 'numeric' }) }
  }
  const label = fmt({ day: 'numeric', month: 'short' })
  const full = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
  return { label, fullLabel: granularity === 'week' ? `Week of ${full}` : full }
}

export type TrendPoint = {
  key: string
  label: string
  fullLabel: string
  /** Whole-number attendance %. */
  rate: number
  counted: number
  attended: number
}

/** Attendance % per day, week or month, oldest first. Buckets with no counted session are left out. */
export function attendanceTrend(records: AttendanceReportItem[], granularity: TrendGranularity): TrendPoint[] {
  const statuses = new Map<string, string[]>()
  for (const r of records) {
    pushTo(statuses, bucketStart(r.sessionDate, granularity), r.status)
  }
  const points: TrendPoint[] = []
  for (const [key, list] of statuses) {
    const tally = tallyAttendance(list)
    const rate = attendancePercent(tally)
    if (rate === null) continue
    points.push({ key, ...formatBucket(key, granularity), rate, counted: tally.counted, attended: tally.attended })
  }
  return points.sort((a, b) => a.key.localeCompare(b.key))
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
