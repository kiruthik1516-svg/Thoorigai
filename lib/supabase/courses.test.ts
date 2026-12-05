import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { COURSE_PUBLIC_COLUMNS, selectCourses } from './courses'

function fakeClient() {
  const builder = { select: vi.fn(() => builder) }
  const client = {
    from: vi.fn(() => ({ select: vi.fn((columns: string, options?: unknown) => ({ columns, options })) })),
    rpc: vi.fn(() => builder),
  }
  return { client, builder }
}

describe('selectCourses', () => {
  it('reads staff rows from the table without the price', () => {
    const { client } = fakeClient()
    const query = selectCourses(client as unknown as SupabaseClient, { withFees: false, count: 'exact' })
    expect(client.from).toHaveBeenCalledWith('courses')
    expect(client.rpc).not.toHaveBeenCalled()
    expect(query).toEqual({ columns: COURSE_PUBLIC_COLUMNS, options: { count: 'exact' } })
    expect(COURSE_PUBLIC_COLUMNS).not.toMatch(/\bfee\b/)
  })

  it('expands a leading * and keeps embeds', () => {
    const { client } = fakeClient()
    expect(
      selectCourses(client as unknown as SupabaseClient, {
        withFees: false,
        columns: '*, category:course_categories(id, name)',
      }),
    ).toEqual({ columns: `${COURSE_PUBLIC_COLUMNS}, category:course_categories(id, name)`, options: undefined })
  })

  it('keeps explicit staff columns as asked', () => {
    const { client } = fakeClient()
    expect(selectCourses(client as unknown as SupabaseClient, { withFees: false, columns: 'id,name' })).toEqual({
      columns: 'id,name',
      options: undefined,
    })
  })

  it('reads whole rows for admins and moderators through manager_courses()', () => {
    const { client, builder } = fakeClient()
    selectCourses(client as unknown as SupabaseClient, { withFees: true, columns: '*', count: 'exact' })
    expect(client.rpc).toHaveBeenCalledWith('manager_courses', {}, { count: 'exact' })
    expect(builder.select).toHaveBeenCalledWith('*')
    expect(client.from).not.toHaveBeenCalled()
  })
})
