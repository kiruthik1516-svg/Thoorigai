'use client'

import { useState, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { Calendar, Users, ClipboardCheck, Download, Search, AlertTriangle, Award, Loader2 } from 'lucide-react'
import type { Student, Course, CourseCategory } from '@/lib/types'
import type { AcademicReportData } from '@/modules/reports/service'
import { KpiCard } from '@/components/ui/KpiCard'
import { toCsv } from '@/lib/csv'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import { PASS_PERCENT } from '@/lib/grading'
import { ReportDateRangeBar } from './report/ReportDateRangeBar'
import { useReportDateRange, type ReportDateRange } from './report/dateRange'
import { useAcademicReportData } from './report/useAcademicReportData'
import {
  WATCHLIST_MIN_SESSIONS,
  academicCourses,
  atRiskStudents,
  attendanceScorePoints,
  attendanceStatusByCourse,
  attendanceTrend,
  courseSummaries,
  filterAssessments,
  filterAttendance,
  matchesAssessment,
  matchesStudent,
  scoreDistribution,
  studentDetail,
  summarizeAssessments,
  summarizeAttendance,
  trendGranularity,
} from './report/academicMetrics'
import { StudentDrillDown } from './report/StudentDrillDown'

// recharts is large, so the chart loads after the KPIs and tables are interactive (same as the financial view).
const chartPlaceholder = () => <div className="h-[260px] rounded-xl bg-[var(--panel)] animate-pulse" aria-hidden />
const AttendanceTrendChart = dynamic(
  () => import('./report/AttendanceTrendChart').then((m) => m.AttendanceTrendChart),
  { ssr: false, loading: chartPlaceholder },
)
const AttendanceScoreScatter = dynamic(
  () => import('./report/AttendanceScoreScatter').then((m) => m.AttendanceScoreScatter),
  { ssr: false, loading: chartPlaceholder },
)
const ScoreDistributionChart = dynamic(
  () => import('./report/ScoreDistributionChart').then((m) => m.ScoreDistributionChart),
  { ssr: false, loading: chartPlaceholder },
)
const AttendanceStatusChart = dynamic(
  () => import('./report/AttendanceStatusChart').then((m) => m.AttendanceStatusChart),
  { ssr: false, loading: chartPlaceholder },
)

const TREND_SUBTITLE = { day: 'per day', week: 'per week (from Monday)', month: 'per month' } as const

type Tab = 'courses' | 'attendance' | 'assessments' | 'students'

const SEARCH_PLACEHOLDER: Record<Tab, string> = {
  courses: 'Search course...',
  attendance: 'Search student or ID...',
  assessments: 'Search assessment...',
  students: 'Search student or ID...',
}

const percentOrDash = (value: number | null) => (value === null ? '—' : `${value}%`)

/** Session dates are plain ISO dates; read them as calendar days so no time zone shifts them. */
function formatDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN')
}

function downloadCsv(rows: (string | number)[][], filename: string) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** Staff page: owns the date range and loads each window's academic data on demand. */
export function StaffReportsClient({
  students,
  academicData,
  initialRange,
  courses,
}: {
  students: Student[]
  /** Academic data the server loaded for `initialRange`. */
  academicData: AcademicReportData
  initialRange: ReportDateRange
  courses?: Course[]
}) {
  const { range, setRange } = useReportDateRange(initialRange)
  const academic = useAcademicReportData(academicData, initialRange, range)
  return (
    <StaffReportsView
      students={students}
      academicData={academic.data}
      loading={academic.loading}
      error={academic.error}
      courses={courses}
      dateRange={range}
      onDateRangeChange={setRange}
    />
  )
}

export function StaffReportsView({
  students = [],
  academicData,
  loading = false,
  error = null,
  courses = [],
  dateRange: range,
  onDateRangeChange: setRange,
}: {
  students: Student[]
  /** Should cover `dateRange`; it is still filtered here, so a wider window is fine while a new one loads. */
  academicData: AcademicReportData
  loading?: boolean
  error?: string | null
  categories?: CourseCategory[]
  courses?: Course[]
  /** Range shared with the other report sections. */
  dateRange: ReportDateRange
  onDateRangeChange: (range: ReportDateRange) => void
}) {
  const [activeTab, setActiveTab] = useState<Tab>('courses')
  const startDateStr = range.start
  const endDateStr = range.end
  const [searchTerm, setSearchTerm] = useState('')
  const [courseId, setCourseId] = useState('all')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null)

  const courseOptions = useMemo(
    () => academicCourses(academicData.attendanceRecords, academicData.assessmentRecords, courses),
    [academicData, courses],
  )
  const selectedCourseName = courseOptions.find((c) => c.id === courseId)?.name

  // Period + course decide the KPIs; the search box only narrows the table on screen.
  const filter = useMemo(
    () => ({ start: startDateStr, end: endDateStr, courseId }),
    [startDateStr, endDateStr, courseId],
  )
  const periodAttendance = useMemo(
    () => filterAttendance(academicData.attendanceRecords, filter),
    [academicData.attendanceRecords, filter],
  )
  const periodAssessments = useMemo(
    () => filterAssessments(academicData.assessmentRecords, filter),
    [academicData.assessmentRecords, filter],
  )
  const attendanceStats = useMemo(() => summarizeAttendance(periodAttendance), [periodAttendance])
  const assessmentStats = useMemo(() => summarizeAssessments(periodAssessments), [periodAssessments])
  const atRisk = useMemo(
    () => atRiskStudents(periodAttendance, periodAssessments, academicData.resultRecords),
    [periodAttendance, periodAssessments, academicData.resultRecords],
  )
  const courseRows = useMemo(
    () => courseSummaries(periodAttendance, periodAssessments, academicData.resultRecords),
    [periodAttendance, periodAssessments, academicData.resultRecords],
  )
  const granularity = trendGranularity(startDateStr, endDateStr)
  const trend = useMemo(() => attendanceTrend(periodAttendance, granularity), [periodAttendance, granularity])
  const scatter = useMemo(
    () => attendanceScorePoints(periodAttendance, periodAssessments, academicData.resultRecords),
    [periodAttendance, periodAssessments, academicData.resultRecords],
  )
  const scoreBins = useMemo(
    () => scoreDistribution(academicData.resultRecords, periodAssessments),
    [academicData.resultRecords, periodAssessments],
  )
  const statusRows = useMemo(() => attendanceStatusByCourse(periodAttendance), [periodAttendance])

  const enrolledCount = useMemo(
    () => (selectedCourseName ? students.filter((s) => s.course === selectedCourseName).length : students.length),
    [students, selectedCourseName],
  )

  const visibleCourses = useMemo(
    () => courseRows.filter((c) => matchesAssessment(searchTerm, c.course)),
    [courseRows, searchTerm],
  )
  const visibleAttendance = useMemo(
    () => periodAttendance.filter((r) => matchesStudent(searchTerm, r.studentName, r.studentRegisterId)),
    [periodAttendance, searchTerm],
  )
  const visibleAssessments = useMemo(
    () => periodAssessments.filter((a) => matchesAssessment(searchTerm, a.title)),
    [periodAssessments, searchTerm],
  )
  const visibleAtRisk = useMemo(
    () => atRisk.filter((s) => matchesStudent(searchTerm, s.name, s.registerId)),
    [atRisk, searchTerm],
  )

  // The drill-down covers the whole period across all of the student's courses, whatever the course filter.
  const drillDown = useMemo(() => {
    if (!selectedStudentId) return null
    const periodOnly = { start: startDateStr, end: endDateStr, courseId: 'all' }
    return studentDetail(
      selectedStudentId,
      filterAttendance(academicData.attendanceRecords, periodOnly),
      filterAssessments(academicData.assessmentRecords, periodOnly),
      academicData.resultRecords,
    )
  }, [selectedStudentId, academicData, startDateStr, endDateStr])

  const fileSuffix = `${startDateStr}_to_${endDateStr}`

  const handleExportAttendanceCSV = () =>
    downloadCsv(
      [
        ['Session Date', 'Register ID', 'Student Name', 'Course', 'Status'],
        ...visibleAttendance.map((r) => [
          r.sessionDate,
          `#${r.studentRegisterId}`,
          r.studentName,
          r.courseName,
          r.status,
        ]),
      ],
      `academic_attendance_report_${fileSuffix}.csv`,
    )

  const handleExportAssessmentsCSV = () =>
    downloadCsv(
      [
        ['Assessment Title', 'Course', 'Date', 'Max Score', 'Avg Score', 'Avg %', 'Graded', 'Passed', 'Failed'],
        ...visibleAssessments.map((a) => [
          a.title,
          a.courseName,
          a.assessmentDate,
          a.maxScore,
          a.resultsCount > 0 ? a.avgScore : '',
          a.avgPercent === null ? '' : Math.round(a.avgPercent),
          a.resultsCount,
          a.passCount,
          a.failCount,
        ]),
      ],
      `academic_assessments_report_${fileSuffix}.csv`,
    )

  const handleExportAtRiskCSV = () =>
    downloadCsv(
      [
        [
          'Student Name',
          'Register ID',
          'Course',
          'Sessions Attended',
          'Sessions Counted',
          'Attendance %',
          'Results Graded',
          'Failed',
          'Avg Score %',
          'Low Attendance',
          'Low Scores',
        ],
        ...visibleAtRisk.map((s) => [
          s.name,
          `#${s.registerId}`,
          s.course,
          s.attended,
          s.counted,
          s.attendanceRate ?? '',
          s.graded,
          s.failed,
          s.avgPercent ?? '',
          s.reasons.includes('attendance') ? 'Yes' : 'No',
          s.reasons.includes('scores') ? 'Yes' : 'No',
        ]),
      ],
      `academic_at_risk_students_${fileSuffix}.csv`,
    )

  const handleExportCoursesCSV = () =>
    downloadCsv(
      [
        [
          'Course',
          'Students Marked',
          'Sessions Counted',
          'Attended',
          'Attendance %',
          'Assessments',
          'Not Graded',
          'Results Graded',
          'Avg Score %',
          'Pass Rate %',
          'At Risk',
        ],
        ...visibleCourses.map((c) => [
          c.course,
          c.studentsMarked,
          c.counted,
          c.attended,
          c.attendanceRate ?? '',
          c.tests,
          c.ungradedTests,
          c.graded,
          c.avgPercent ?? '',
          c.passRate ?? '',
          c.atRisk,
        ]),
      ],
      `academic_course_summary_${fileSuffix}.csv`,
    )

  const exportForTab: Record<Tab, () => void> = {
    courses: handleExportCoursesCSV,
    attendance: handleExportAttendanceCSV,
    assessments: handleExportAssessmentsCSV,
    students: handleExportAtRiskCSV,
  }

  const studentButton = (studentId: string, name: string) => (
    <button
      type="button"
      onClick={() => setSelectedStudentId(studentId)}
      title={`Show ${name}'s attendance and results`}
      className="text-left font-bold hover:underline cursor-pointer"
    >
      {name}
    </button>
  )

  const tabButton = (tab: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setActiveTab(tab)}
      aria-pressed={activeTab === tab}
      className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
        activeTab === tab ? 'text-white shadow-xs' : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
      style={activeTab === tab ? { background: 'linear-gradient(135deg, var(--g1), var(--g1b))' } : {}}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-6">
      {/* Top Header & Date Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)]">Reports</h1>
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold"
              style={{ background: 'var(--panel)', color: 'var(--g1)' }}
            >
              Staff Academic Reports
            </span>
          </div>
          <p className="text-xs text-[var(--mute)] mt-1">
            Audit classroom attendance records, student evaluations, test pass rates, and learner retention.
          </p>
        </div>

        <ReportDateRangeBar
          idPrefix="staff-rep"
          range={range}
          onChange={setRange}
          downloadHref={`/api/reports/export?startDate=${startDateStr}&endDate=${endDateStr}`}
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-500/10 text-[#b53c37] border border-rose-500/20"
        >
          <AlertTriangle size={14} aria-hidden />
          {error} The figures below may be incomplete.
        </div>
      ) : loading ? (
        <div role="status" className="flex items-center gap-2 text-xs text-[var(--mute)]">
          <Loader2 size={14} className="animate-spin" aria-hidden />
          Loading attendance and assessments for these dates…
        </div>
      ) : null}

      <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        {/* KPI Cards: the selected period and course */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title="Period Attendance"
            value={attendanceStats.rate === null ? '—' : `${attendanceStats.rate}%`}
            subtitle={`${attendanceStats.attended} attended / ${attendanceStats.counted} counted sessions`}
            icon={Calendar}
          />

          <KpiCard
            title="Students Marked"
            value={attendanceStats.studentsMarked}
            subtitle={`With attendance in period · ${enrolledCount} enrolled`}
            icon={Users}
          />

          <KpiCard
            title="Assessments"
            value={assessmentStats.tests}
            subtitle={
              assessmentStats.ungradedTests > 0
                ? `${assessmentStats.graded} results graded · ${assessmentStats.ungradedTests} not graded yet`
                : `${assessmentStats.graded} results graded`
            }
            icon={ClipboardCheck}
          />

          <KpiCard
            title="Average Score"
            value={assessmentStats.avgPercent === null ? '—' : `${assessmentStats.avgPercent}%`}
            subtitle={
              assessmentStats.passRate === null
                ? 'No graded results in period'
                : `${assessmentStats.passRate}% pass rate`
            }
            icon={Award}
          />
        </div>

        {/* Attendance trend over the period */}
        <section className="panel">
          <div className="panel-header chart-panel-header">
            <div>
              <h2>Attendance trend</h2>
              <p>
                Attendance rate {TREND_SUBTITLE[granularity]}
                {selectedCourseName ? ` · ${selectedCourseName}` : ' · all courses'}. Late counts as attended; Exempt is
                left out.
              </p>
            </div>
          </div>
          <AttendanceTrendChart data={trend} granularity={granularity} />
        </section>

        {/* Attendance against scores, and how the scores spread */}
        <div className="report-grid">
          <section className="panel">
            <div className="panel-header chart-panel-header">
              <div>
                <h2>Attendance vs score</h2>
                <p>
                  One dot per student per course. The shaded corner is below {LOW_ATTENDANCE_PERCENT}% attendance and
                  the {PASS_PERCENT}% pass mark. Click a dot to open the student.
                </p>
              </div>
            </div>
            <AttendanceScoreScatter
              points={scatter.points}
              missing={scatter.missing}
              onSelectStudent={setSelectedStudentId}
            />
          </section>

          <section className="panel">
            <div className="panel-header chart-panel-header">
              <div>
                <h2>Score distribution</h2>
                <p>
                  Every graded result in the period, by share of its test&apos;s max score, coloured by grade
                  {selectedCourseName ? ` · ${selectedCourseName}` : ''}.
                </p>
              </div>
            </div>
            <ScoreDistributionChart bins={scoreBins} />
          </section>
        </div>

        <section className="panel">
          <div className="panel-header chart-panel-header">
            <div>
              <h2>Attendance by status</h2>
              <p>How each course&apos;s attendance marks split between present, late, absent and exempt.</p>
            </div>
          </div>
          <AttendanceStatusChart rows={statusRows} />
        </section>

        {/* Tabs & Search / Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--panel)] border border-[var(--border)] gap-1">
            {tabButton('courses', `By Course (${visibleCourses.length})`)}
            {tabButton('attendance', `Attendance Logs (${visibleAttendance.length})`)}
            {tabButton('assessments', `Assessments & Grading (${visibleAssessments.length})`)}
            {tabButton('students', `At Risk (${visibleAtRisk.length})`)}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="text-xs px-3 py-1.5 border border-[var(--border)] rounded-full max-w-56 focus:outline-none focus:ring-1 focus:ring-[var(--g1)] bg-[var(--card)] text-[var(--text)] cursor-pointer"
            >
              <option value="all">All courses</option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mute)]" />
              <input
                type="text"
                aria-label={SEARCH_PLACEHOLDER[activeTab].replace('...', '')}
                placeholder={SEARCH_PLACEHOLDER[activeTab]}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="text-xs pl-8 pr-3 py-1.5 border border-[var(--border)] rounded-full w-48 focus:outline-none focus:ring-1 focus:ring-[var(--g1)] bg-[var(--card)] text-[var(--text)] placeholder-[var(--mute)]"
              />
            </div>

            <button
              type="button"
              onClick={exportForTab[activeTab]}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
            >
              <Download size={13} />
              Export CSV
            </button>
          </div>
        </div>

        {/* Tab: per-course summary */}
        {activeTab === 'courses' && (
          <div
            role="region"
            aria-label="Report table"
            tabIndex={0}
            className="stack-table bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-xs overflow-x-auto"
          >
            <table className="min-w-full divide-y divide-[var(--border)] text-xs">
              <thead className="bg-[var(--panel)]">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Course</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Students</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Attendance</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Assessments</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Avg Score</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Pass Rate</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">At Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleCourses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--mute)]">
                      {searchTerm
                        ? 'No courses match this search.'
                        : 'No attendance or assessments recorded in this date range.'}
                    </td>
                  </tr>
                ) : (
                  visibleCourses.map((c) => {
                    const lowAttendance = c.attendanceRate !== null && c.attendanceRate < LOW_ATTENDANCE_PERCENT
                    return (
                      <tr key={c.courseId} className="hover:bg-[var(--panel)] transition-colors">
                        <td className="px-4 py-2.5 font-bold text-[var(--text)]">
                          {courseId === c.courseId ? (
                            c.course
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCourseId(c.courseId)}
                              title={`Show only ${c.course}`}
                              className="text-left font-bold hover:underline cursor-pointer"
                            >
                              {c.course}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--mute)]">{c.studentsMarked}</td>
                        <td className="px-4 py-2.5">
                          {c.attendanceRate === null ? (
                            <span className="text-[var(--mute)]">—</span>
                          ) : (
                            <div className="flex items-center gap-2 min-w-[9rem]">
                              <div className="h-1.5 w-16 rounded-full bg-[var(--panel)] overflow-hidden" aria-hidden>
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${c.attendanceRate}%`,
                                    background: lowAttendance ? '#b53c37' : 'var(--g1)',
                                  }}
                                />
                              </div>
                              <span className={`font-bold ${lowAttendance ? 'text-[#b53c37]' : 'text-[var(--text)]'}`}>
                                {c.attendanceRate}%
                              </span>
                              <span className="text-[var(--mute)]">
                                ({c.attended}/{c.counted})
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--mute)]">
                          {c.tests}
                          {c.ungradedTests > 0 && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-[#854d0e]">
                              {c.ungradedTests} not graded
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-bold" style={{ color: 'var(--g1)' }}>
                          {percentOrDash(c.avgPercent)}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--text)]">{percentOrDash(c.passRate)}</td>
                        <td className="px-4 py-2.5">
                          {c.atRisk > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-[#b53c37]">
                              {c.atRisk}
                            </span>
                          ) : (
                            <span className="text-[var(--mute)]">0</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 1: Attendance Logs Table */}
        {activeTab === 'attendance' && (
          <div
            role="region"
            aria-label="Report table"
            tabIndex={0}
            className="stack-table bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-xs overflow-x-auto"
          >
            <table className="min-w-full divide-y divide-[var(--border)] text-xs">
              <thead className="bg-[var(--panel)]">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Date</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Student</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Course</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[var(--mute)]">
                      {searchTerm
                        ? 'No attendance records match this search.'
                        : 'No attendance records logged in this date range.'}
                    </td>
                  </tr>
                ) : (
                  visibleAttendance.slice(0, 50).map((r) => (
                    <tr key={r.id} className="hover:bg-[var(--panel)] transition-colors">
                      <td className="px-4 py-2.5 font-mono text-[var(--mute)]">{formatDay(r.sessionDate)}</td>
                      <td className="px-4 py-2.5 font-bold text-[var(--text)]">
                        <div className="flex items-center gap-1.5">
                          {studentButton(r.studentId, r.studentName)}
                          <span className="text-[11px] text-[var(--mute)] font-mono">#{r.studentRegisterId}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[var(--mute)]">{r.courseName}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            r.status === 'Present'
                              ? 'bg-emerald-500/15 text-[#1b7a4b]'
                              : r.status === 'Absent'
                                ? 'bg-rose-500/15 text-[#b53c37]'
                                : r.status === 'Exempt' || r.status === 'Excused'
                                  ? 'bg-sky-500/15 text-sky-800'
                                  : 'bg-amber-500/15 text-[#854d0e]'
                          }`}
                        >
                          {r.status === 'Excused' ? 'Exempt' : r.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {visibleAttendance.length > 50 && (
              <div className="p-3 text-center text-xs text-[var(--mute)] bg-[var(--panel)] border-t border-[var(--border)]">
                Showing first 50 of {visibleAttendance.length} records. Click &quot;Export CSV&quot; for the complete
                file.
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Assessments Table */}
        {activeTab === 'assessments' && (
          <div
            role="region"
            aria-label="Report table"
            tabIndex={0}
            className="stack-table bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-xs overflow-x-auto"
          >
            <table className="min-w-full divide-y divide-[var(--border)] text-xs">
              <thead className="bg-[var(--panel)]">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Assessment</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Course</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Date</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Avg Score</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Graded</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Pass / Fail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleAssessments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--mute)]">
                      {searchTerm ? 'No assessments match this search.' : 'No assessments recorded in this date range.'}
                    </td>
                  </tr>
                ) : (
                  visibleAssessments.map((a) => (
                    <tr key={a.id} className="hover:bg-[var(--panel)] transition-colors">
                      <td className="px-4 py-2.5 font-bold text-[var(--text)]">{a.title}</td>
                      <td className="px-4 py-2.5 text-[var(--mute)]">{a.courseName}</td>
                      <td className="px-4 py-2.5 font-mono text-[var(--mute)]">{formatDay(a.assessmentDate)}</td>
                      <td className="px-4 py-2.5">
                        {a.avgPercent === null ? (
                          <span className="text-[var(--mute)]">— / {a.maxScore}</span>
                        ) : (
                          <span className="inline-flex items-baseline gap-1.5">
                            <span className="font-bold" style={{ color: 'var(--g1)' }}>
                              {Math.round(a.avgPercent)}%
                            </span>
                            <span className="text-[var(--mute)]">
                              ({a.avgScore} / {a.maxScore})
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--mute)]">
                        {a.resultsCount > 0 ? (
                          `${a.resultsCount} graded`
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-[#854d0e]">
                            Not graded
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {a.resultsCount > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#1b7a4b] font-bold">{a.passCount} pass</span>
                            <span className="text-[var(--mute)]">/</span>
                            <span className="text-[#b53c37] font-semibold">{a.failCount} fail</span>
                          </div>
                        ) : (
                          <span className="text-[var(--mute)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab: students at risk for attendance or scores */}
        {activeTab === 'students' && (
          <div
            role="region"
            aria-label="Report table"
            tabIndex={0}
            className="stack-table bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-xs overflow-x-auto"
          >
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-[var(--text)] uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle size={15} className="text-[#854d0e]" />
                  Students at Risk
                </h3>
                <p className="text-[11px] text-[var(--mute)] mt-0.5">
                  Per course, in the selected period: attendance below {LOW_ATTENDANCE_PERCENT}% (with at least{' '}
                  {WATCHLIST_MIN_SESSIONS} counted sessions), or an average score below the {PASS_PERCENT}% pass mark.
                  Click a name for their full record.
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-[#854d0e]">
                {visibleAtRisk.length} At Risk
              </span>
            </div>

            <table className="min-w-full divide-y divide-[var(--border)] text-xs">
              <thead className="bg-[var(--panel)]">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Student</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Course</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Attendance</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Avg Score</th>
                  <th className="px-4 py-3 text-left font-bold text-[var(--mute)]">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleAtRisk.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#1b7a4b] font-bold">
                      {searchTerm ? 'No at-risk students match this search.' : 'No student is at risk in this period.'}
                    </td>
                  </tr>
                ) : (
                  visibleAtRisk.map((s) => {
                    const lowAttendance = s.reasons.includes('attendance')
                    const lowScores = s.reasons.includes('scores')
                    return (
                      <tr key={`${s.studentId}|${s.courseId}`} className="hover:bg-[var(--panel)] transition-colors">
                        <td className="px-4 py-2.5 font-bold text-[var(--text)]">
                          {studentButton(s.studentId, s.name)}
                          <span className="ml-1.5 text-[11px] text-[var(--mute)] font-mono">#{s.registerId}</span>
                        </td>
                        <td className="px-4 py-2.5 text-[var(--mute)]">{s.course}</td>
                        <td className="px-4 py-2.5">
                          {s.attendanceRate === null ? (
                            <span className="text-[var(--mute)]">—</span>
                          ) : (
                            <>
                              <span className={`font-bold ${lowAttendance ? 'text-[#b53c37]' : 'text-[var(--text)]'}`}>
                                {s.attendanceRate}%
                              </span>
                              <span className="ml-1 text-[var(--mute)]">
                                ({s.attended}/{s.counted})
                              </span>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {s.avgPercent === null ? (
                            <span className="text-[var(--mute)]">—</span>
                          ) : (
                            <>
                              <span className={`font-bold ${lowScores ? 'text-[#b53c37]' : 'text-[var(--text)]'}`}>
                                {s.avgPercent}%
                              </span>
                              <span className="ml-1 text-[var(--mute)]">
                                ({s.failed} of {s.graded} failed)
                              </span>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {lowAttendance && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-[#b53c37]">
                                Low attendance
                              </span>
                            )}
                            {lowScores && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-[#854d0e]">
                                Low scores
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {drillDown && (
        <StudentDrillDown
          detail={drillDown}
          periodLabel={`${formatDay(startDateStr)} – ${formatDay(endDateStr)}`}
          onClose={() => setSelectedStudentId(null)}
        />
      )}
    </div>
  )
}
