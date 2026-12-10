import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  profile: { id: 'u1', role: 'staff', courseScope: 'all' },
  rows: {} as Record<string, { course_id: string }[]>,
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/current-profile', () => ({ getCurrentProfile: async () => mocks.profile }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () => ({ eq: async () => ({ data: mocks.rows[table] ?? [], error: null }) }),
    }),
  }),
}))
vi.mock('@/modules/courses/service', () => ({
  getCachedCourseOptions: async () => [
    { id: 'c1', name: 'Web', fee: 0 },
    { id: 'c2', name: 'AI', fee: 0 },
    { id: 'c3', name: 'Marketing', fee: 0 },
  ],
}))

import { getMyCourses } from './my-courses'

describe('getMyCourses', () => {
  beforeEach(() => {
    mocks.profile = { id: 'u1', role: 'staff', courseScope: 'all' }
    mocks.rows = {}
  })

  it('joins assigned and pinned courses, once each', async () => {
    mocks.rows = {
      course_trainers: [{ course_id: 'c1' }],
      user_pinned_courses: [{ course_id: 'c1' }, { course_id: 'c3' }],
    }
    await expect(getMyCourses()).resolves.toEqual([
      { id: 'c1', name: 'Web' },
      { id: 'c3', name: 'Marketing' },
    ])
  })

  it('is empty for staff with nothing assigned or pinned', async () => {
    await expect(getMyCourses()).resolves.toEqual([])
  })

  it('does not apply to managers or to staff already limited to their courses', async () => {
    mocks.profile = { id: 'u1', role: 'moderator', courseScope: 'all' }
    await expect(getMyCourses()).resolves.toBeNull()
    mocks.profile = { id: 'u1', role: 'staff', courseScope: 'assigned' }
    await expect(getMyCourses()).resolves.toBeNull()
  })
})
