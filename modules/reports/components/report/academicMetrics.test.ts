import { describe, expect, it } from 'vitest'
import type { AssessmentReportItem, AttendanceReportItem } from '@/modules/reports/service'
import {
  academicCourses,
  attendanceWatchlist,
  filterAssessments,
  filterAttendance,
  matchesAssessment,
  matchesStudent,
  summarizeAssessments,
  summarizeAttendance,
} from './academicMetrics'

let seq = 0
const mark = (
  studentId: string,
  status: AttendanceReportItem['status'],
  overrides: Partial<AttendanceReportItem> = {},
): AttendanceReportItem => ({
  id: `a${++seq}`,
  sessionDate: '2026-11-10',
  status,
  studentId,
  studentName: `Student ${studentId}`,
  studentRegisterId: Number(studentId.replace(/\D/g, '')) || 0,
  courseId: 'c1',
  courseName: 'Full Stack',
  ...overrides,
})

const assessment = (overrides: Partial<AssessmentReportItem> = {}): AssessmentReportItem => ({
  id: `t${++seq}`,
  title: 'Quiz',
  courseId: 'c1',
  courseName: 'Full Stack',
  maxScore: 50,
  assessmentDate: '2026-11-10',
  resultsCount: 0,
  avgScore: 0,
  avgPercent: null,
  passCount: 0,
  failCount: 0,
  ...overrides,
})

const november = { start: '2026-11-01', end: '2026-11-30', courseId: 'all' }

describe('filterAttendance / filterAssessments', () => {
  it('keeps both ends of the range and drops dates outside it', () => {
    const records = [
      mark('s1', 'Present', { sessionDate: '2026-10-31' }),
      mark('s1', 'Present', { sessionDate: '2026-11-01' }),
      mark('s1', 'Present', { sessionDate: '2026-11-30' }),
      mark('s1', 'Present', { sessionDate: '2026-12-01' }),
    ]
    expect(filterAttendance(records, november).map((r) => r.sessionDate)).toEqual(['2026-11-01', '2026-11-30'])
  })

  it('filters by course id', () => {
    const records = [mark('s1', 'Present'), mark('s2', 'Present', { courseId: 'c2', courseName: 'Design' })]
    expect(filterAttendance(records, { ...november, courseId: 'c2' }).map((r) => r.studentId)).toEqual(['s2'])
    const tests = [assessment(), assessment({ courseId: 'c2' })]
    expect(filterAssessments(tests, { ...november, courseId: 'c1' })).toHaveLength(1)
  })
})

describe('summarizeAttendance', () => {
  it('counts Late as attended, leaves Exempt out, and counts distinct students', () => {
    const s = summarizeAttendance([
      mark('s1', 'Present'),
      mark('s1', 'Late'),
      mark('s2', 'Absent'),
      mark('s2', 'Exempt'),
    ])
    expect(s).toEqual({ marks: 4, counted: 3, attended: 2, absent: 1, rate: 67, studentsMarked: 2 })
  })

  it('has no rate when nothing counts', () => {
    expect(summarizeAttendance([]).rate).toBeNull()
    expect(summarizeAttendance([mark('s1', 'Exempt')]).rate).toBeNull()
  })
})

describe('summarizeAssessments', () => {
  it('averages percentages weighted by graded results, not raw marks', () => {
    // 10 results averaging 40/50 (80%) and 2 results averaging 30/100 (30%).
    const s = summarizeAssessments([
      assessment({ maxScore: 50, resultsCount: 10, avgScore: 40, avgPercent: 80, passCount: 10 }),
      assessment({ maxScore: 100, resultsCount: 2, avgScore: 30, avgPercent: 30, passCount: 0, failCount: 2 }),
    ])
    expect(s.avgPercent).toBe(72) // (80*10 + 30*2) / 12 = 71.67
    expect(s.passRate).toBe(83) // 10 of 12
    expect(s.graded).toBe(12)
  })

  it('leaves ungraded tests out of the average and counts them separately', () => {
    const s = summarizeAssessments([
      assessment({ resultsCount: 4, avgScore: 25, avgPercent: 50, passCount: 4 }),
      assessment(), // nothing graded
    ])
    expect(s.avgPercent).toBe(50)
    expect(s.tests).toBe(2)
    expect(s.ungradedTests).toBe(1)
  })

  it('has no average or pass rate when nothing is graded', () => {
    expect(summarizeAssessments([assessment()])).toMatchObject({ avgPercent: null, passRate: null })
  })
})

describe('attendanceWatchlist', () => {
  it('lists students under the threshold, lowest first', () => {
    const records = [
      // s1: 1 of 4 → 25%
      mark('s1', 'Present'),
      mark('s1', 'Absent'),
      mark('s1', 'Absent'),
      mark('s1', 'Absent'),
      // s2: 2 of 4 → 50%
      mark('s2', 'Present'),
      mark('s2', 'Late'),
      mark('s2', 'Absent'),
      mark('s2', 'Absent'),
      // s3: 3 of 4 → 75%, not listed
      mark('s3', 'Present'),
      mark('s3', 'Present'),
      mark('s3', 'Present'),
      mark('s3', 'Absent'),
    ]
    expect(attendanceWatchlist(records).map((s) => [s.studentId, s.rate])).toEqual([
      ['s1', 25],
      ['s2', 50],
    ])
  })

  it('skips students with too few counted sessions', () => {
    const records = [mark('s1', 'Absent'), mark('s1', 'Absent'), mark('s1', 'Exempt'), mark('s1', 'Exempt')]
    expect(attendanceWatchlist(records)).toEqual([])
    expect(attendanceWatchlist(records, 2)).toHaveLength(1)
  })

  it('judges each course separately', () => {
    const design = { courseId: 'c2', courseName: 'Design' }
    const records = [
      mark('s1', 'Present'),
      mark('s1', 'Present'),
      mark('s1', 'Present'),
      mark('s1', 'Absent', design),
      mark('s1', 'Absent', design),
      mark('s1', 'Absent', design),
    ]
    const list = attendanceWatchlist(records)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ course: 'Design', counted: 3, attended: 0, rate: 0 })
  })
})

describe('academicCourses', () => {
  it('lists each course in the data once, by name', () => {
    expect(
      academicCourses(
        [mark('s1', 'Present'), mark('s2', 'Present', { courseId: 'c2', courseName: 'Design' })],
        [assessment({ courseId: 'c3', courseName: 'AI' }), assessment()],
      ),
    ).toEqual([
      { id: 'c3', name: 'AI' },
      { id: 'c2', name: 'Design' },
      { id: 'c1', name: 'Full Stack' },
    ])
  })

  it('includes the courses the viewer can see even with no data in the period', () => {
    expect(academicCourses([], [], [{ id: 'c9', name: 'Cloud' }])).toEqual([{ id: 'c9', name: 'Cloud' }])
  })
})

describe('search', () => {
  it('matches student name or register id, and assessment title', () => {
    expect(matchesStudent('', 'Asha', 9001)).toBe(true)
    expect(matchesStudent(' asha ', 'Asha K', 9001)).toBe(true)
    expect(matchesStudent('9001', 'Asha K', 9001)).toBe(true)
    expect(matchesStudent('ravi', 'Asha K', 9001)).toBe(false)
    expect(matchesAssessment('mid', 'Midterm')).toBe(true)
    expect(matchesAssessment('final', 'Midterm')).toBe(false)
  })
})
