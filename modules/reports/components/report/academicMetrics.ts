import { attendancePercent, isLowAttendance, tallyAttendance } from '@/lib/attendance'
import { PASS_MARK, isPassingScore } from '@/lib/grading'
import type { AssessmentReportItem, AttendanceReportItem, ResultReportItem } from '@/modules/reports/service'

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

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

/** A graded result with its assessment's details. */
export type GradedResult = {
  id: string
  assessmentId: string
  studentId: string
  studentName: string
  studentRegisterId: number
  title: string
  courseId: string
  course: string
  date: string
  score: number
  maxScore: number
  /** Share of max score, 0–100 unrounded; null when the max score is 0. */
  percent: number | null
  passed: boolean
}

/**
 * Joins results to the assessments given. Results whose assessment is not in the list are dropped,
 * so passing period- or course-filtered assessments filters the results the same way.
 */
export function gradedResults(results: ResultReportItem[], assessments: AssessmentReportItem[]): GradedResult[] {
  const byId = new Map(assessments.map((a) => [a.id, a]))
  const graded: GradedResult[] = []
  for (const r of results) {
    const a = byId.get(r.assessmentId)
    if (!a) continue
    graded.push({
      id: r.id,
      assessmentId: a.id,
      studentId: r.studentId,
      studentName: r.studentName,
      studentRegisterId: r.studentRegisterId,
      title: a.title,
      courseId: a.courseId,
      course: a.courseName,
      date: a.assessmentDate,
      score: r.score,
      maxScore: a.maxScore,
      percent: a.maxScore > 0 ? (r.score / a.maxScore) * 100 : null,
      passed: isPassingScore(r.score, a.maxScore),
    })
  }
  return graded
}

/** Mean of the percentages, rounded; null when none has a percentage. */
function meanPercent(results: GradedResult[]): number | null {
  const percents = results.map((r) => r.percent).filter((p): p is number => p !== null)
  return percents.length > 0 ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length) : null
}

export type AtRiskReason = 'attendance' | 'scores'

export type AtRiskEntry = {
  studentId: string
  name: string
  registerId: number
  courseId: string
  course: string
  counted: number
  attended: number
  attendanceRate: number | null
  graded: number
  failed: number
  avgPercent: number | null
  reasons: AtRiskReason[]
}

/**
 * Students at risk in a course over the records given, for either reason:
 * - attendance: below the threshold with at least `minSessions` counted sessions (the watchlist rule);
 * - scores: an average below the pass mark across their graded results.
 * Students with both reasons come first, then the lowest figures.
 */
export function atRiskStudents(
  attendance: AttendanceReportItem[],
  assessments: AssessmentReportItem[],
  results: ResultReportItem[],
  minSessions = WATCHLIST_MIN_SESSIONS,
): AtRiskEntry[] {
  type Group = { name: string; registerId: number; course: string; statuses: string[]; results: GradedResult[] }
  const groups = new Map<string, Group>()
  const group = (studentId: string, courseId: string, init: () => Omit<Group, 'statuses' | 'results'>) => {
    const key = `${studentId}|${courseId}`
    let g = groups.get(key)
    if (!g) {
      g = { ...init(), statuses: [], results: [] }
      groups.set(key, g)
    }
    return g
  }
  for (const r of attendance) {
    group(r.studentId, r.courseId, () => ({
      name: r.studentName,
      registerId: r.studentRegisterId,
      course: r.courseName,
    })).statuses.push(r.status)
  }
  for (const r of gradedResults(results, assessments)) {
    group(r.studentId, r.courseId, () => ({
      name: r.studentName,
      registerId: r.studentRegisterId,
      course: r.course,
    })).results.push(r)
  }

  const passPercent = PASS_MARK * 100
  const list: AtRiskEntry[] = []
  for (const [key, g] of groups) {
    const [studentId, courseId] = key.split('|')
    const tally = tallyAttendance(g.statuses)
    const avgPercent = meanPercent(g.results)
    const reasons: AtRiskReason[] = []
    if (tally.counted >= minSessions && isLowAttendance(tally)) reasons.push('attendance')
    if (avgPercent !== null && avgPercent < passPercent) reasons.push('scores')
    if (reasons.length === 0) continue
    list.push({
      studentId,
      name: g.name,
      registerId: g.registerId,
      courseId,
      course: g.course,
      counted: tally.counted,
      attended: tally.attended,
      attendanceRate: attendancePercent(tally),
      graded: g.results.length,
      failed: g.results.filter((r) => !r.passed).length,
      avgPercent,
      reasons,
    })
  }
  const lowest = (e: AtRiskEntry) => Math.min(e.attendanceRate ?? 101, e.avgPercent ?? 101)
  return list.sort(
    (a, b) => b.reasons.length - a.reasons.length || lowest(a) - lowest(b) || a.name.localeCompare(b.name),
  )
}

export type StudentCourseDetail = {
  courseId: string
  course: string
  counted: number
  attended: number
  attendanceRate: number | null
  graded: number
  failed: number
  avgPercent: number | null
}

export type StudentDetail = {
  studentId: string
  name: string
  registerId: number
  /** Most recent first. */
  sessions: AttendanceReportItem[]
  /** Most recent first. */
  results: GradedResult[]
  attendance: AttendanceSummary
  late: number
  exempt: number
  avgPercent: number | null
  failed: number
  courses: StudentCourseDetail[]
}

/** One student's sessions and results in the records given, with totals overall and per course. */
export function studentDetail(
  studentId: string,
  attendance: AttendanceReportItem[],
  assessments: AssessmentReportItem[],
  results: ResultReportItem[],
): StudentDetail | null {
  const sessions = attendance
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
  const graded = gradedResults(
    results.filter((r) => r.studentId === studentId),
    assessments,
  ).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
  const who = sessions[0] ?? graded[0]
  if (!who) return null

  const courseNames = new Map<string, string>()
  for (const s of sessions) courseNames.set(s.courseId, s.courseName)
  for (const r of graded) courseNames.set(r.courseId, r.course)
  const courses = [...courseNames.entries()]
    .map(([courseId, course]): StudentCourseDetail => {
      const tally = tallyAttendance(sessions.filter((s) => s.courseId === courseId).map((s) => s.status))
      const courseResults = graded.filter((r) => r.courseId === courseId)
      return {
        courseId,
        course,
        counted: tally.counted,
        attended: tally.attended,
        attendanceRate: attendancePercent(tally),
        graded: courseResults.length,
        failed: courseResults.filter((r) => !r.passed).length,
        avgPercent: meanPercent(courseResults),
      }
    })
    .sort((a, b) => a.course.localeCompare(b.course))

  return {
    studentId,
    name: who.studentName,
    registerId: who.studentRegisterId,
    sessions,
    results: graded,
    attendance: summarizeAttendance(sessions),
    late: sessions.filter((s) => s.status === 'Late').length,
    exempt: sessions.filter((s) => s.status === 'Exempt' || s.status === 'Excused').length,
    avgPercent: meanPercent(graded),
    failed: graded.filter((r) => !r.passed).length,
    courses,
  }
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
  /** Students at risk in this course, for attendance or scores (see atRiskStudents). */
  atRisk: number
}

/** One row per course with attendance or assessments in the records given, by course name. */
export function courseSummaries(
  attendance: AttendanceReportItem[],
  assessments: AssessmentReportItem[],
  results: ResultReportItem[] = [],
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
  for (const entry of atRiskStudents(attendance, assessments, results, minSessions)) {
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
