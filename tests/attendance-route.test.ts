import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// The handlers are called directly: signing in and role checks are covered by the withApi tests.
vi.mock('@/lib/http/handler', () => ({
  withApi: (_options: unknown, handler: unknown) => handler,
}))
vi.mock('@/lib/supabase/profile-names', () => ({
  lookupProfileNames: async () => new Map([['other-user', { id: 'other-user', fullName: 'Priya', role: 'staff' }]]),
}))

import { DELETE, POST } from '@/app/api/attendance/route'

type Handler = (context: Record<string, unknown>) => Promise<Response>

const rows: Record<string, Record<string, unknown> | null> = {}
const upsert = vi.fn()
let saveError: { message: string } | null = null
const remove = vi.fn()
const supabase = {
  from: (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
      single: async () =>
        saveError ? { data: null, error: saveError } : { data: { id: 'a1', marked_by: 'me' }, error: null },
      upsert: (values: unknown) => {
        upsert(values)
        return query
      },
      delete: () => {
        remove()
        return query
      },
      then: (resolve: (value: unknown) => unknown) => resolve({ data: [{ id: 'a1' }], error: null }),
    }
    return query
  },
}

const mark = (body: Record<string, unknown>) =>
  (POST as unknown as Handler)({
    body: { studentId: 42, courseId: 'CRS-01', sessionDate: '2026-12-09', status: 'Absent', ...body },
    supabase,
    user: { id: 'me' },
    role: 'staff',
  })

const clear = (query: Record<string, unknown>) =>
  (DELETE as unknown as Handler)({
    query: { studentId: 42, courseId: 'CRS-01', sessionDate: '2026-12-09', ...query },
    supabase,
    user: { id: 'me' },
  })

describe('/api/attendance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    saveError = null
    rows.students = { id: 's1', register_id: 42, name: 'Asha', course: 'Web', batch_start_date: '2026-12-01' }
    rows.courses = { id: 'CRS-01', name: 'Web' }
    rows.attendance = null
    rows.profiles = { full_name: 'Me' }
  })

  it('refuses a date before the student’s batch starts', async () => {
    const response = await mark({ sessionDate: '2026-11-30' })
    expect(response.status).toBe(400)
    expect((await response.json()).error.message).toContain("Asha's batch starts on 1 Dec 2026")
    expect(upsert).not.toHaveBeenCalled()
  })

  it('explains that classes are closed when the database refuses a new mark on a closed day', async () => {
    saveError = { message: 'CLASSES_CLOSED: classes are closed on that day. Only an admin can mark attendance for it.' }
    const response = await mark({})
    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'CLASSES_CLOSED',
        message: 'Classes are closed on this day. Only an admin can mark attendance for it.',
      },
    })
  })

  it('does not change another person’s mark until they confirm', async () => {
    rows.attendance = { status: 'Present', marked_by: 'other-user' }
    const refused = await mark({})
    expect(refused.status).toBe(409)
    await expect(refused.json()).resolves.toMatchObject({
      error: { code: 'ATTENDANCE_MARKED_BY_OTHER', message: 'Priya already marked Asha as Present.' },
      existing: { status: 'Present', markedBy: 'Priya' },
    })
    expect(upsert).not.toHaveBeenCalled()

    expect((await mark({ overwrite: true })).status).toBe(200)
    expect(upsert).toHaveBeenCalledOnce()
  })

  it('saves over your own mark, or the same mark, without asking', async () => {
    rows.attendance = { status: 'Present', marked_by: 'me' }
    expect((await mark({})).status).toBe(200)
    rows.attendance = { status: 'Absent', marked_by: 'other-user' }
    expect((await mark({})).status).toBe(200)
  })

  it('asks before clearing another person’s mark', async () => {
    rows.attendance = { status: 'Present', marked_by: 'other-user' }
    expect((await clear({})).status).toBe(409)
    expect(remove).not.toHaveBeenCalled()
    expect((await clear({ overwrite: '1' })).status).toBe(200)
    expect(remove).toHaveBeenCalledOnce()
  })
})
