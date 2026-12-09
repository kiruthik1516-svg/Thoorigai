import { describe, expect, it } from 'vitest'
import {
  atRiskStudents,
  buildInsights,
  buildRegister,
  insightKey,
  registerLetter,
  type AttendanceMark,
} from './insights'

const mark = (registerId: number, sessionDate: string, status: string, courseId = 'c1'): AttendanceMark => ({
  registerId,
  studentName: `S${registerId}`,
  courseId,
  courseName: 'Course',
  sessionDate,
  status,
})

describe('buildInsights', () => {
  const today = '2026-12-08'
  it('counts the absence streak from the latest session and skips exempt days', () => {
    const insights = buildInsights(
      [
        mark(1, '2026-12-01', 'Present'),
        mark(1, '2026-12-02', 'Absent'),
        mark(1, '2026-12-03', 'Exempt'),
        mark(1, '2026-12-04', 'Absent'),
        mark(1, '2026-12-05', 'Absent'),
      ],
      today,
    )
    const one = insights.get(insightKey('c1', 1))!
    expect(one.streak).toBe(3)
    expect(one.lastPresent).toBe('2026-12-01')
    expect(one.strip.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
  })

  it('compares the last 30 days with the 30 before', () => {
    const marks: AttendanceMark[] = []
    // Previous window (Oct 10 - Nov 8): 4 of 4 present. Recent window (Nov 9 - Dec 8): 1 of 4 present.
    for (const d of ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15']) marks.push(mark(2, d, 'Present'))
    for (const [d, s] of [
      ['2026-11-10', 'Present'],
      ['2026-11-11', 'Absent'],
      ['2026-11-12', 'Absent'],
      ['2026-11-13', 'Absent'],
    ])
      marks.push(mark(2, d, s))
    const trend = buildInsights(marks, today).get(insightKey('c1', 2))!.trend
    expect(trend).toEqual({ direction: 'down', points: -75 })
  })

  it('gives no trend without enough sessions in both windows', () => {
    expect(buildInsights([mark(3, '2026-12-01', 'Present')], today).get(insightKey('c1', 3))!.trend).toBeNull()
  })
})

describe('atRiskStudents', () => {
  const summary = [
    {
      courseId: 'c1',
      courseName: 'A',
      registerId: 1,
      studentName: 'Low',
      sessions: 10,
      presentSessions: 5,
      percent: 50,
    },
    {
      courseId: 'c1',
      courseName: 'A',
      registerId: 2,
      studentName: 'Fine',
      sessions: 10,
      presentSessions: 9,
      percent: 90,
    },
    {
      courseId: 'c1',
      courseName: 'A',
      registerId: 3,
      studentName: 'Streak',
      sessions: 10,
      presentSessions: 8,
      percent: 80,
    },
    { courseId: 'c1', courseName: 'A', registerId: 4, studentName: 'New', sessions: 2, presentSessions: 0, percent: 0 },
  ]
  it('flags low rates and long streaks, worst first, and ignores students with too few sessions', () => {
    const insights = buildInsights(
      [mark(3, '2026-12-03', 'Absent'), mark(3, '2026-12-04', 'Absent'), mark(3, '2026-12-05', 'Absent')],
      '2026-12-08',
    )
    const result = atRiskStudents(summary, insights, new Map([[1, '9876543210']]), 75)
    expect(result.map((r) => r.registerId)).toEqual([1, 3])
    expect(result[0].phone).toBe('9876543210')
    expect(result[1].streak).toBe(3)
  })
})

describe('buildRegister', () => {
  it('lays one month out by student and day', () => {
    const register = buildRegister(
      [
        { registerId: 1, name: 'Asha' },
        { registerId: 2, name: 'Bala' },
      ],
      [
        { registerId: 1, sessionDate: '2026-12-01', status: 'Present' },
        { registerId: 1, sessionDate: '2026-12-02', status: 'Absent' },
        { registerId: 2, sessionDate: '2026-12-01', status: 'Exempt' },
        { registerId: 2, sessionDate: '2026-11-30', status: 'Present' },
      ],
      '2026-12',
    )
    expect(register.dates).toEqual(['2026-12-01', '2026-12-02'])
    expect(register.rows[0]).toMatchObject({ attended: 1, counted: 2, percent: 50 })
    expect(register.rows[1]).toMatchObject({ counted: 0, percent: null })
    expect(registerLetter('Exempt')).toBe('E')
    expect(registerLetter(undefined)).toBe('')
  })
})
