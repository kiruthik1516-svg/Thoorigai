import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  results: {} as Record<string, { data?: any; error?: Error | null }[]>,
  client: {} as any,
  profile: { id: 'u1', role: 'admin', fullName: 'Admin' } as { id: string; role: string; fullName: string },
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => mocks.client }))
vi.mock('@/lib/auth/current-profile', () => ({ getCurrentProfile: async () => mocks.profile }))

import { getAllStudents, getAllPayments, getStaffAcademicReportData } from './service'

function setResults(table: string, ...results: { data?: any; error?: Error | null }[]) {
  mocks.results[table] = results
}

function makeClient() {
  const client: any = {
    // Admins and moderators read whole student rows through manager_students() (same queue as the table).
    rpc: vi.fn((name: string) => client.from(name === 'manager_students' ? 'students' : name)),
    from: vi.fn((table: string) => {
      const queue = mocks.results[table] ?? []
      const current = queue.shift() ?? { data: [], error: null }
      const query: any = {}
      // Reads are paged (range); the next call for the table returns an empty page and ends the loop.
      for (const method of ['select', 'order', 'limit', 'eq', 'range', 'is', 'gte', 'lte']) {
        query[method] = vi.fn(() => query)
      }
      query.then = (resolve: (value: any) => unknown, reject: (error: unknown) => unknown) =>
        Promise.resolve(current).then(resolve, reject)
      return query
    }),
  }
  return client
}

describe('reports service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.results = {}
    mocks.client = makeClient()
    mocks.profile = { id: 'u1', role: 'admin', fullName: 'Admin' }
  })

  it('reads every page of students, not just the first 1000 rows', async () => {
    const page = (start: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `s${start + i}`,
        register_id: start + i,
        name: 'S',
        course: 'C',
        total: 100,
        paid: 0,
      }))
    setResults('students', { data: page(1, 1000), error: null }, { data: page(1001, 5), error: null })
    const students = await getAllStudents()
    expect(students).toHaveLength(1005)
  })

  it('never gives staff fee or paid amounts', async () => {
    mocks.profile = { id: 'u2', role: 'staff', fullName: 'Staff' }
    setResults('students', {
      data: [
        { id: 's1', register_id: 101, name: 'Jane', course: 'C', total: 5000000, paid: 2500000, status: 'Pending' },
      ],
      error: null,
    })
    const [student] = await getAllStudents()
    expect(student).toMatchObject({ total: 0, paid: 0, moneyHidden: true })
    expect(mocks.client.rpc).not.toHaveBeenCalled()
  })

  it('fetches all students and maps them', async () => {
    setResults('students', {
      data: [
        {
          id: 's1',
          register_id: 101,
          name: 'Jane Doe',
          course: 'Design',
          joining_date: '2026-01-01',
          total_fees: 50000,
          pending_fees: 10000,
          status: 'Active',
          email: 'jane@example.com',
          phone: '9876543210',
        },
      ],
      error: null,
    })

    const students = await getAllStudents()
    expect(students).toHaveLength(1)
    expect(students[0].name).toBe('Jane Doe')
    expect(students[0].registerId).toBe(101)
  })

  it('throws on error when fetching all students', async () => {
    setResults('students', { data: null, error: new Error('student db err') })
    await expect(getAllStudents()).rejects.toThrow('student db err')
  })

  it('fetches all payments and maps student names', async () => {
    setResults('payments', {
      data: [
        {
          id: 'p1',
          student_id: 's1',
          student_register_id: 101,
          method: 'UPI',
          amount: 25000,
          invoice: 'INV-001',
          payment_date: '2026-02-01',
          transaction_id: 'TX123',
          custom_note: null,
          gst_rate: 18,
          cgst: 2250,
          sgst: 2250,
          students: { id: 's1', name: 'Jane Doe' },
        },
      ],
      error: null,
    })

    const payments = await getAllPayments()
    expect(payments).toHaveLength(1)
    expect(payments[0].invoice).toBe('INV-001')
    expect(payments[0].student).toBe('Jane Doe')
  })

  it('throws on error when fetching all payments', async () => {
    setResults('payments', { data: null, error: new Error('payment db err') })
    await expect(getAllPayments()).rejects.toThrow('payment db err')
  })

  it('fetches and maps academic report data for staff', async () => {
    setResults('attendance', {
      data: [
        {
          id: 'att-1',
          session_date: '2026-09-30',
          status: 'Present',
          course_id: 'c1',
          student_id: 's1',
          students: { register_id: 101, name: 'Jane Doe' },
          courses: { name: 'Full Stack' },
        },
      ],
      error: null,
    })

    setResults('assessments', {
      data: [
        {
          id: 'ass-1',
          title: 'Midterm',
          max_score: 100,
          assessment_date: '2026-09-25',
          course_id: 'c1',
          courses: { name: 'Full Stack' },
        },
      ],
      error: null,
    })

    setResults('assessment_results', {
      data: [
        { id: 'res-1', assessment_id: 'ass-1', student_id: 's1', score: 85 },
        { id: 'res-2', assessment_id: 'ass-1', student_id: 's2', score: 35 },
      ],
      error: null,
    })

    const report = await getStaffAcademicReportData()
    expect(report.attendanceRecords).toHaveLength(1)
    expect(report.attendanceRecords[0].studentName).toBe('Jane Doe')
    expect(report.attendanceRecords[0].status).toBe('Present')

    expect(report.assessmentRecords).toHaveLength(1)
    expect(report.assessmentRecords[0].title).toBe('Midterm')
    expect(report.assessmentRecords[0].resultsCount).toBe(2)
    expect(report.assessmentRecords[0].passCount).toBe(1)
    expect(report.assessmentRecords[0].failCount).toBe(1)
    expect(report.assessmentRecords[0].avgScore).toBe(60)
    expect(report.assessmentRecords[0].avgPercent).toBe(60)
  })

  it('reports the average as a share of the max score, and none when nothing is graded', async () => {
    setResults('attendance', { data: [], error: null })
    setResults('assessments', {
      data: [
        { id: 'q1', title: 'Quiz', max_score: 20, assessment_date: '2026-09-25', course_id: 'c1', courses: null },
        { id: 'q2', title: 'Empty', max_score: 20, assessment_date: '2026-09-26', course_id: 'c1', courses: null },
      ],
      error: null,
    })
    setResults('assessment_results', {
      data: [
        { id: 'r1', assessment_id: 'q1', student_id: 's1', score: 15 },
        { id: 'r2', assessment_id: 'q1', student_id: 's2', score: 12 },
      ],
      error: null,
    })

    const report = await getStaffAcademicReportData()
    const [quiz, empty] = report.assessmentRecords
    expect(quiz.avgScore).toBe(13.5)
    expect(quiz.avgPercent).toBe(67.5)
    expect(empty.resultsCount).toBe(0)
    expect(empty.avgPercent).toBeNull()
    expect(report.resultRecords.map((r) => [r.assessmentId, r.studentId, r.score])).toEqual([
      ['q1', 's1', 15],
      ['q1', 's2', 12],
    ])
    expect(report.resultRecords[0].studentName).toBe('Unknown') // no student embedded in this fixture
  })

  it('throws on errors in getStaffAcademicReportData', async () => {
    setResults('attendance', { data: null, error: new Error('att fail') })
    setResults('assessments', { data: [], error: null })
    setResults('assessment_results', { data: [], error: null })
    await expect(getStaffAcademicReportData()).rejects.toThrow('att fail')
  })
})
