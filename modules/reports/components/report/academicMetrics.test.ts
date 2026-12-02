import { describe, expect, it } from 'vitest'
import type { AssessmentReportItem, AttendanceReportItem, ResultReportItem } from '@/modules/reports/service'
import {
  academicCourses,
  atRiskStudents,
  attendanceScorePoints,
  attendanceStatusByCourse,
  attendanceTrend,
  courseSummaries,
  filterAssessments,
  filterAttendance,
  gradedResults,
  matchesAssessment,
  matchesStudent,
  scoreDistribution,
  summarizeAssessments,
  studentDetail,
  summarizeAttendance,
  trendGranularity,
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

describe('atRiskStudents: attendance', () => {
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
    expect(atRiskStudents(records, [], []).map((s) => [s.studentId, s.attendanceRate])).toEqual([
      ['s1', 25],
      ['s2', 50],
    ])
  })

  it('skips students with too few counted sessions', () => {
    const records = [mark('s1', 'Absent'), mark('s1', 'Absent'), mark('s1', 'Exempt'), mark('s1', 'Exempt')]
    expect(atRiskStudents(records, [], [])).toEqual([])
    expect(atRiskStudents(records, [], [], 2)).toHaveLength(1)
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
    const list = atRiskStudents(records, [], [])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ course: 'Design', counted: 3, attended: 0, attendanceRate: 0 })
  })
})

const result = (studentId: string, assessmentId: string, score: number): ResultReportItem => ({
  id: `r${++seq}`,
  assessmentId,
  studentId,
  studentName: `Student ${studentId}`,
  studentRegisterId: Number(studentId.replace(/\D/g, '')) || 0,
  score,
})

describe('gradedResults', () => {
  it('joins results to their assessment and drops results for assessments not given', () => {
    const quiz = assessment({ id: 'q1', title: 'Quiz', maxScore: 50 })
    const graded = gradedResults([result('s1', 'q1', 19), result('s1', 'q1', 20), result('s1', 'other', 50)], [quiz])
    expect(graded.map((r) => [r.title, r.percent, r.passed])).toEqual([
      ['Quiz', 38, false], // below 40% of 50
      ['Quiz', 40, true], // exactly the pass mark
    ])
  })

  it('has no percentage for a zero max score', () => {
    const [r] = gradedResults([result('s1', 'q0', 0)], [assessment({ id: 'q0', maxScore: 0 })])
    expect(r.percent).toBeNull()
  })
})

describe('atRiskStudents', () => {
  const quiz = assessment({ id: 'q1', maxScore: 100 })
  const quiz2 = assessment({ id: 'q2', maxScore: 100 })

  it('flags low attendance, low scores, or both, and puts both first', () => {
    const attendance = [
      // s1: 1 of 4 → low attendance
      ...['Present', 'Absent', 'Absent', 'Absent'].map((s) => mark('s1', s as AttendanceReportItem['status'])),
      // s2: 4 of 4
      ...[1, 2, 3, 4].map(() => mark('s2', 'Present')),
      // s3: 0 of 3 → low attendance
      ...[1, 2, 3].map(() => mark('s3', 'Absent')),
    ]
    const results = [
      result('s1', 'q1', 90), // s1 scores fine
      result('s2', 'q1', 30),
      result('s2', 'q2', 40), // s2 averages 35% → low scores
      result('s3', 'q1', 10), // s3 averages 10% → both
    ]
    const list = atRiskStudents(attendance, [quiz, quiz2], results)
    expect(list.map((e) => [e.studentId, e.reasons])).toEqual([
      ['s3', ['attendance', 'scores']],
      ['s1', ['attendance']],
      ['s2', ['scores']],
    ])
    expect(list[2]).toMatchObject({ attendanceRate: 100, avgPercent: 35, graded: 2, failed: 1 })
  })

  it('does not flag attendance with too few sessions, but still flags scores', () => {
    const list = atRiskStudents([mark('s1', 'Absent')], [quiz], [result('s1', 'q1', 5)])
    expect(list).toHaveLength(1)
    expect(list[0].reasons).toEqual(['scores'])
    expect(list[0].attendanceRate).toBe(0)
  })

  it('counts a student with only results under the course of the assessment', () => {
    const design = assessment({ id: 'd1', courseId: 'c2', courseName: 'Design', maxScore: 10 })
    const [entry] = atRiskStudents([], [design], [result('s9', 'd1', 1)])
    expect(entry).toMatchObject({ courseId: 'c2', course: 'Design', counted: 0, attendanceRate: null })
  })
})

describe('attendanceScorePoints', () => {
  it('plots students with both figures, flags the at-risk ones, and counts the rest', () => {
    const quiz = assessment({ id: 'q1', maxScore: 10 })
    const { points, missing } = attendanceScorePoints(
      [
        ...[1, 2, 3, 4].map(() => mark('s1', 'Absent')), // s1: 0% attendance
        mark('s2', 'Present'), // s2: 100%
        mark('s3', 'Present'), // s3: attendance only
      ],
      [quiz],
      [result('s1', 'q1', 2), result('s2', 'q1', 9), result('s4', 'q1', 5)], // s4: score only
    )
    expect(points.map((p) => [p.studentId, p.attendanceRate, p.avgPercent, p.reasons.length > 0])).toEqual([
      ['s1', 0, 20, true],
      ['s2', 100, 90, false],
    ])
    expect(missing).toBe(2)
  })
})

describe('scoreDistribution', () => {
  it('bins results in 5% steps with each bin inside one grade', () => {
    const quiz = assessment({ id: 'q1', maxScore: 100 })
    const bins = scoreDistribution(
      [
        result('a', 'q1', 39.99),
        result('b', 'q1', 40),
        result('c', 'q1', 84.9),
        result('d', 'q1', 85),
        result('e', 'q1', 100),
      ],
      [quiz],
    )
    expect(bins).toHaveLength(20)
    const counts = Object.fromEntries(bins.filter((b) => b.count > 0).map((b) => [b.from, b.count]))
    expect(counts).toEqual({ 35: 1, 40: 1, 80: 1, 85: 1, 95: 1 })
    expect(bins.find((b) => b.from === 35)!.grade).toBe('Remedial')
    expect(bins.find((b) => b.from === 40)!.grade).toBe('Pass')
    expect(bins.find((b) => b.from === 80)!.grade).toBe('First Class')
    expect(bins.find((b) => b.from === 85)!.grade).toBe('Distinction')
  })

  it('ignores results for assessments outside the list', () => {
    const bins = scoreDistribution([result('a', 'elsewhere', 50)], [assessment({ id: 'q1' })])
    expect(bins.every((b) => b.count === 0)).toBe(true)
  })
})

describe('attendanceStatusByCourse', () => {
  it('counts each status per course, with Excused as Exempt', () => {
    const design = { courseId: 'c2', courseName: 'Design' }
    const rows = attendanceStatusByCourse([
      mark('s1', 'Present'),
      mark('s1', 'Late'),
      mark('s2', 'Absent'),
      mark('s2', 'Excused'),
      mark('s3', 'Exempt', design),
    ])
    expect(rows).toEqual([
      { courseId: 'c2', course: 'Design', total: 1, present: 0, late: 0, absent: 0, exempt: 1 },
      { courseId: 'c1', course: 'Full Stack', total: 4, present: 1, late: 1, absent: 1, exempt: 1 },
    ])
  })
})

describe('studentDetail', () => {
  it("collects one student's sessions and results, newest first, with per-course totals", () => {
    const design = { courseId: 'c2', courseName: 'Design' }
    const detail = studentDetail(
      's1',
      [
        mark('s1', 'Present', { sessionDate: '2026-11-02' }),
        mark('s1', 'Late', { sessionDate: '2026-11-05' }),
        mark('s1', 'Exempt', { sessionDate: '2026-11-06' }),
        mark('s1', 'Absent', { ...design, sessionDate: '2026-11-03' }),
        mark('s2', 'Absent', { sessionDate: '2026-11-04' }),
      ],
      [
        assessment({ id: 'q1', title: 'Quiz', maxScore: 20, assessmentDate: '2026-11-04' }),
        assessment({ id: 'q2', title: 'Final', maxScore: 20, assessmentDate: '2026-11-09', ...design }),
      ],
      [result('s1', 'q1', 18), result('s1', 'q2', 4), result('s2', 'q1', 20)],
    )!
    expect(detail.sessions.map((s) => s.sessionDate)).toEqual(['2026-11-06', '2026-11-05', '2026-11-03', '2026-11-02'])
    expect(detail.results.map((r) => r.title)).toEqual(['Final', 'Quiz'])
    expect(detail.attendance).toMatchObject({ counted: 3, attended: 2, rate: 67, absent: 1 })
    expect(detail).toMatchObject({ late: 1, exempt: 1, avgPercent: 55, failed: 1 })
    expect(detail.courses).toEqual([
      expect.objectContaining({ course: 'Design', attendanceRate: 0, avgPercent: 20, failed: 1 }),
      expect.objectContaining({ course: 'Full Stack', attendanceRate: 100, avgPercent: 90, failed: 0 }),
    ])
  })

  it('returns null for a student with nothing in the period', () => {
    expect(studentDetail('nobody', [mark('s1', 'Present')], [], [])).toBeNull()
  })
})

describe('courseSummaries', () => {
  it('combines attendance, assessments and at-risk counts per course', () => {
    const design = { courseId: 'c2', courseName: 'Design' }
    const rows = courseSummaries(
      [
        mark('s1', 'Present'),
        mark('s1', 'Absent'),
        mark('s1', 'Absent'),
        mark('s1', 'Absent'), // s1: 25%, at risk
        mark('s2', 'Present'),
        mark('s2', 'Late'),
        mark('s2', 'Present'), // s2: 100%
        mark('s3', 'Present', design),
      ],
      [
        assessment({ resultsCount: 2, avgScore: 30, avgPercent: 60, passCount: 2 }),
        assessment(), // not graded
        assessment({ ...design, resultsCount: 1, avgScore: 10, avgPercent: 20, passCount: 0, failCount: 1 }),
      ],
    )
    expect(rows.map((r) => r.course)).toEqual(['Design', 'Full Stack'])
    expect(rows[1]).toEqual({
      courseId: 'c1',
      course: 'Full Stack',
      studentsMarked: 2,
      counted: 7,
      attended: 4,
      attendanceRate: 57,
      tests: 2,
      ungradedTests: 1,
      graded: 2,
      avgPercent: 60,
      passRate: 100,
      atRisk: 1,
    })
    expect(rows[0]).toMatchObject({ studentsMarked: 1, attendanceRate: 100, avgPercent: 20, passRate: 0, atRisk: 0 })
  })

  it('lists a course that only has assessments, with no attendance rate', () => {
    const rows = courseSummaries([], [assessment({ resultsCount: 1, avgScore: 25, avgPercent: 50, passCount: 1 })])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ studentsMarked: 0, attendanceRate: null, avgPercent: 50 })
  })
})

describe('trendGranularity', () => {
  it('uses days up to a month, weeks up to about six months, then months', () => {
    expect(trendGranularity('2026-12-01', '2026-12-01')).toBe('day')
    expect(trendGranularity('2026-01-01', '2026-01-31')).toBe('day')
    expect(trendGranularity('2026-01-01', '2026-02-01')).toBe('week')
    expect(trendGranularity('2026-01-01', '2026-07-02')).toBe('week')
    expect(trendGranularity('2026-01-01', '2026-12-31')).toBe('month')
  })
})

describe('attendanceTrend', () => {
  it('gives one point per day with sessions, oldest first', () => {
    const points = attendanceTrend(
      [
        mark('s1', 'Present', { sessionDate: '2026-11-04' }),
        mark('s2', 'Absent', { sessionDate: '2026-11-04' }),
        mark('s1', 'Late', { sessionDate: '2026-11-03' }),
        mark('s1', 'Exempt', { sessionDate: '2026-11-05' }), // nothing counted: no point
      ],
      'day',
    )
    expect(points.map((p) => [p.key, p.rate, p.attended, p.counted])).toEqual([
      ['2026-11-03', 100, 1, 1],
      ['2026-11-04', 50, 1, 2],
    ])
    expect(points[0].label).toBe('3 Nov')
  })

  it('groups weeks from Monday', () => {
    // 2026-11-01 is a Sunday; 2 to 8 Nov is one week starting Monday 2 Nov.
    const points = attendanceTrend(
      [
        mark('s1', 'Absent', { sessionDate: '2026-11-01' }),
        mark('s1', 'Present', { sessionDate: '2026-11-02' }),
        mark('s1', 'Present', { sessionDate: '2026-11-08' }),
      ],
      'week',
    )
    expect(points.map((p) => [p.key, p.rate])).toEqual([
      ['2026-10-26', 0],
      ['2026-11-02', 100],
    ])
    expect(points[1].fullLabel).toBe('Week of 2 Nov 2026')
  })

  it('groups by calendar month', () => {
    const points = attendanceTrend(
      [
        mark('s1', 'Present', { sessionDate: '2026-10-31' }),
        mark('s1', 'Absent', { sessionDate: '2026-11-01' }),
        mark('s1', 'Present', { sessionDate: '2026-11-30' }),
      ],
      'month',
    )
    expect(points.map((p) => [p.key, p.rate])).toEqual([
      ['2026-10-01', 100],
      ['2026-11-01', 50],
    ])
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
