import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  listPayments: vi.fn(),
  from: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: mocks.rpc,
    from: mocks.from,
  }),
}))
vi.mock('@/lib/server-data', () => ({ listPayments: mocks.listPayments }))

import {
  getAttentionInputs,
  getDashboardSummary,
  getDashboardSummaryForPeriod,
  getRecentPayments,
  getStaffDashboardData,
} from './service'

const summary = {
  studentCount: 12,
  revenuePaise: 540_000,
  outstandingPaise: 120_000,
  eligibleCount: 4,
  monthlyRevenuePaise: 75_000,
  courseMix: [{ course: 'Web Development', studentCount: 8 }],
}

describe('dashboard service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.rpc.mockResolvedValue({ data: summary, error: null })
  })

  it('maps the dashboard summary and its course mix', async () => {
    await expect(getDashboardSummary()).resolves.toEqual(summary)
    expect(mocks.rpc).toHaveBeenCalledWith('get_dashboard_summary')
  })

  it('calls the date-range RPC with validated range values', async () => {
    await expect(getDashboardSummaryForPeriod('2026-04-01', '2027-03-31')).resolves.toEqual(summary)
    expect(mocks.rpc).toHaveBeenCalledWith('get_dashboard_summary_for_period', {
      p_start_date: '2026-04-01',
      p_end_date: '2027-03-31',
    })
  })

  it('rejects RPC errors, missing payloads, invalid totals and invalid course mixes', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: new Error('offline') })
    await expect(getDashboardSummary()).rejects.toThrow('Unable to load dashboard summary.')
    mocks.rpc.mockResolvedValueOnce({ data: null, error: null })
    await expect(getDashboardSummary()).rejects.toThrow('Dashboard summary is unavailable.')
    mocks.rpc.mockResolvedValueOnce({ data: { ...summary, revenuePaise: -1 }, error: null })
    await expect(getDashboardSummary()).rejects.toThrow('invalid totals')
    mocks.rpc.mockResolvedValueOnce({ data: { ...summary, courseMix: [null] }, error: null })
    await expect(getDashboardSummary()).rejects.toThrow('course mix is invalid')
  })

  it('uses an empty course mix for malformed optional values and delegates recent payments', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: { ...summary, courseMix: null }, error: null })
    await expect(getDashboardSummary()).resolves.toMatchObject({ courseMix: [] })
    mocks.listPayments.mockResolvedValue([{ id: 'p1' }])
    await expect(getRecentPayments()).resolves.toEqual([{ id: 'p1' }])
    expect(mocks.listPayments).toHaveBeenCalledWith(expect.anything(), { page: 1, pageSize: 5 })
  })

  it('aggregates staff academic dashboard metrics including attendance and assessments', async () => {
    mocks.from.mockImplementation((table: string) => {
      const query: any = {}
      for (const m of ['select', 'order', 'limit', 'eq', 'in']) {
        query[m] = vi.fn(() => query)
      }
      // Paged reads: anything after the first page is empty.
      query.from = 0
      query.range = vi.fn((from: number) => {
        query.from = from
        return query
      })
      query.then = (resolve: (val: any) => any) => {
        if (query.from > 0) return resolve({ data: [], error: null })
        if (table === 'attendance_summary') {
          return resolve({
            data: [
              { student_id: '1', course_name: 'Dev', sessions: 4, present_sessions: 4 },
              { student_id: '2', course_name: 'Dev', sessions: 4, present_sessions: 1 },
              // A course student 1 has left: it must not pull their attendance down.
              { student_id: '1', course_name: 'Old Course', sessions: 20, present_sessions: 0 },
            ],
            error: null,
          })
        }
        if (table === 'students') {
          return resolve({
            data: [
              { id: '1', register_id: 101, name: 'Alice', course: 'Dev', status: 'Active', phone: '123' },
              { id: '2', register_id: 102, name: 'Bob', course: 'Dev', status: 'Active', phone: null },
            ],
            count: 2,
          })
        }
        if (table === 'attendance') {
          return resolve({
            data: [
              { id: 'a1', status: 'Present', course_id: 'c1', student_id: '1' },
              { id: 'a2', status: 'Absent', course_id: 'c1', student_id: '2' },
            ],
          })
        }
        if (table === 'assessments') {
          return resolve({
            data: [
              {
                id: 'as1',
                title: 'Test 1',
                course_id: 'c1',
                max_score: 50,
                assessment_date: '2026-09-29',
                courses: { name: 'Dev' },
              },
            ],
            count: 1,
          })
        }
        if (table === 'course_materials') {
          return resolve({ count: 5 })
        }
        if (table === 'course_categories') {
          return resolve({ data: [{ id: 'cat1', name: 'Elite', duration: '12 weeks' }] })
        }
        if (table === 'courses') {
          return resolve({ data: [{ id: 'c1', name: 'Dev', duration: '3 Months', category_id: 'cat1' }] })
        }
        return resolve({ data: [] })
      }
      return query
    })

    const staffData = await getStaffDashboardData()
    expect(staffData.totalStudents).toBe(2)
    expect(staffData.todayAttendance.totalMarked).toBe(2)
    expect(staffData.todayAttendance.present).toBe(1)
    expect(staffData.todayAttendance.absent).toBe(1)
    expect(staffData.todayAttendance.rate).toBe(50)
    expect(staffData.recentAssessments).toHaveLength(1)
    expect(staffData.materialsCount).toBe(5)
    expect(staffData.categoryMix).toEqual([
      { id: 'cat1', name: 'Elite', duration: '12 weeks', courseNames: ['Dev'], studentCount: 2 },
    ])
    // Bob attended 1 of 4 counted sessions (25%), below the 75% watchlist line.
    expect(staffData.lowAttendanceStudents.map((s) => s.name)).toEqual(['Bob'])
    expect(staffData.lowAttendanceStudents[0].rate).toBe(25)

    // Limited to a course with nobody in it: the same rows drop out of every figure.
    const other = await getStaffDashboardData([{ id: 'c9', name: 'Design' }])
    expect(other.totalStudents).toBe(0)
    expect(other.todayAttendance.totalMarked).toBe(0)
    expect(other.lowAttendanceStudents).toEqual([])
    expect(other.categoryMix.map((row) => row.studentCount).reduce((a, b) => a + b, 0)).toBe(0)

    const own = await getStaffDashboardData([{ id: 'c1', name: 'dev ' }])
    expect(own.totalStudents).toBe(2)
    expect(own.todayAttendance.totalMarked).toBe(2)
  })

  describe('getAttentionInputs', () => {
    // A chainable query that records its filters and answers from `answer`.
    function mockTables(answer: (table: string, query: any) => any) {
      const calls: Record<string, any> = {}
      mocks.from.mockImplementation((table: string) => {
        const query: any = { table, filters: [] as unknown[][], from: 0 }
        for (const m of ['select', 'order', 'limit', 'eq', 'is']) {
          query[m] = vi.fn((...args: unknown[]) => {
            query.filters.push([m, ...args])
            return query
          })
        }
        query.range = vi.fn((from: number) => {
          query.from = from
          return query
        })
        query.then = (resolve: (val: any) => any, reject?: (err: unknown) => any) =>
          Promise.resolve(query.from > 0 ? { data: [], error: null } : answer(table, query)).then(resolve, reject)
        ;(calls[table] ??= []).push(query)
        return query
      })
      return calls
    }

    it("collects certified students, today's marks and the last marked day", async () => {
      const calls = mockTables((table, query) => {
        if (table === 'certificates')
          return {
            data: [{ student_register_id: 1001 }, { student_register_id: null }, { student_register_id: 1002 }],
            error: null,
          }
        if (query.filters.some(([m]: unknown[]) => m === 'eq')) return { count: 0, error: null }
        return { data: [{ session_date: '2026-11-28' }], error: null }
      })
      await expect(getAttentionInputs()).resolves.toEqual({
        certifiedRegisterIds: new Set([1001, 1002]),
        markedToday: 0,
        lastMarkedDate: '2026-11-28',
      })
      // Revoked certificates do not count.
      expect(calls.certificates[0].filters).toContainEqual(['is', 'revoked_at', null])
    })

    it('copes with no attendance at all', async () => {
      mockTables((table, query) => {
        if (table === 'certificates') return { data: [], error: null }
        if (query.filters.some(([m]: unknown[]) => m === 'eq')) return { count: null, error: null }
        return { data: [], error: null }
      })
      await expect(getAttentionInputs()).resolves.toEqual({
        certifiedRegisterIds: new Set(),
        markedToday: 0,
        lastMarkedDate: null,
      })
    })

    it('fails when a read fails, so the page can leave the panel out', async () => {
      mockTables((table) => {
        if (table === 'attendance') return { data: null, error: new Error('offline') }
        return { data: [], error: null }
      })
      await expect(getAttentionInputs()).rejects.toThrow('offline')
    })
  })
})
