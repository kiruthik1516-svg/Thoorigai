import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { STUDENT_PUBLIC_COLUMNS, selectStudents } from './students'

function fakeClient() {
  const builder = { select: vi.fn(() => builder) }
  const client = {
    from: vi.fn(() => ({ select: vi.fn((columns: string, options?: unknown) => ({ columns, options })) })),
    rpc: vi.fn(() => builder),
  }
  return { client, builder }
}

describe('selectStudents', () => {
  it('reads staff rows from the table without the fee columns', () => {
    const { client } = fakeClient()
    const query = selectStudents(client as unknown as SupabaseClient, { withFees: false, count: 'exact' })
    expect(client.from).toHaveBeenCalledWith('students')
    expect(client.rpc).not.toHaveBeenCalled()
    expect(query).toEqual({ columns: STUDENT_PUBLIC_COLUMNS, options: { count: 'exact' } })
    expect(STUDENT_PUBLIC_COLUMNS.split(',')).not.toEqual(expect.arrayContaining(['total']))
    expect(STUDENT_PUBLIC_COLUMNS).not.toMatch(/\b(total|paid|status)\b/)
  })

  it('keeps explicit staff columns as asked', () => {
    const { client } = fakeClient()
    expect(selectStudents(client as unknown as SupabaseClient, { withFees: false, columns: 'id,name' })).toEqual({
      columns: 'id,name',
      options: undefined,
    })
  })

  it('reads whole rows for admins and moderators through manager_students()', () => {
    const { client, builder } = fakeClient()
    selectStudents(client as unknown as SupabaseClient, { withFees: true, columns: 'total,paid', count: 'exact' })
    expect(client.rpc).toHaveBeenCalledWith('manager_students', {}, { count: 'exact' })
    expect(builder.select).toHaveBeenCalledWith('total,paid')
    expect(client.from).not.toHaveBeenCalled()
  })
})
