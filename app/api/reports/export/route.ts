import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { toCsv } from '@/lib/csv'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import { getStaffAcademicReportData } from '@/modules/reports/service'
import { PASS_PERCENT } from '@/lib/grading'
import { reportRangeQuery } from '@/modules/reports/schemas'
import {
  WATCHLIST_MIN_SESSIONS,
  atRiskStudents,
  courseSummaries,
  summarizeAssessments,
  summarizeAttendance,
} from '@/modules/reports/components/report/academicMetrics'

/**
 * Academic CSV for the Staff & Academic report: attendance and assessments in the range, for the
 * courses the caller can see. It holds no money, so staff and admins get the same shape; the
 * financial CSV is built on the Financial tab from the same numbers shown there.
 */
export const GET = withApi({ roles: rolesFor('reports', 'export'), query: reportRangeQuery }, async ({ query }) => {
  const data = await getStaffAcademicReportData({ startDate: query.startDate, endDate: query.endDate })
  const attendance = summarizeAttendance(data.attendanceRecords)
  const assessments = summarizeAssessments(data.assessmentRecords)
  const atRisk = atRiskStudents(data.attendanceRecords, data.assessmentRecords, data.resultRecords)
  const pct = (value: number | null) => (value === null ? '' : `${value}%`)

  const rows: (string | number)[][] = [
    ['Report', 'Value'],
    ['Start date', query.startDate],
    ['End date', query.endDate],
    ['Attendance marks', attendance.marks],
    ['Attendance rate (Late counts, Exempt left out)', pct(attendance.rate)],
    ['Assessments', assessments.tests],
    ['Average score (share of max score, per graded result)', pct(assessments.avgPercent)],
    ['Pass rate', pct(assessments.passRate)],
    ['Pass mark', `${PASS_PERCENT}%`],
    [
      `At risk (attendance below ${LOW_ATTENDANCE_PERCENT}% with ${WATCHLIST_MIN_SESSIONS}+ sessions, or average below ${PASS_PERCENT}%)`,
      atRisk.length,
    ],
    [],
    [
      'Course',
      'Students marked',
      'Sessions counted',
      'Attended',
      'Attendance %',
      'Assessments',
      'Not graded',
      'Results graded',
      'Average %',
      'Pass rate %',
      'At risk',
    ],
    ...courseSummaries(data.attendanceRecords, data.assessmentRecords, data.resultRecords).map((c) => [
      c.course,
      c.studentsMarked,
      c.counted,
      c.attended,
      pct(c.attendanceRate),
      c.tests,
      c.ungradedTests,
      c.graded,
      pct(c.avgPercent),
      pct(c.passRate),
      c.atRisk,
    ]),
    [],
    ['Assessment', 'Course', 'Date', 'Max score', 'Graded', 'Average', 'Average %', 'Passed', 'Failed'],
    ...data.assessmentRecords.map((a) => [
      a.title,
      a.courseName,
      a.assessmentDate,
      a.maxScore,
      a.resultsCount,
      a.resultsCount > 0 ? a.avgScore : '',
      a.avgPercent === null ? '' : Math.round(a.avgPercent),
      a.passCount,
      a.failCount,
    ]),
    [],
    ['At-risk student', 'Register ID', 'Course', 'Attendance %', 'Sessions counted', 'Average %', 'Failed', 'Why'],
    ...atRisk.map((s) => [
      s.name,
      `#${s.registerId}`,
      s.course,
      pct(s.attendanceRate),
      s.counted,
      pct(s.avgPercent),
      `${s.failed} of ${s.graded}`,
      s.reasons.map((r) => (r === 'attendance' ? 'Low attendance' : 'Low scores')).join(' + '),
    ]),
  ]
  const csv = `${toCsv(rows)}\r\n`
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="thoorigai-academic-report-${query.startDate}-to-${query.endDate}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
})
