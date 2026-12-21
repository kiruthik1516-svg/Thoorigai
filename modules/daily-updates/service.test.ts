import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  profile: { id: 'user-1', role: 'staff', fullName: 'Asha' } as { id: string; role: string; fullName: string },
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: mocks.rpc, from: mocks.from }) }))
vi.mock('@/lib/auth/current-profile', () => ({ getCurrentProfile: async () => mocks.profile }))

import {
  acknowledgeDailyUpdate,
  addDailyUpdateReply,
  getMyActivity,
  getMyUpdateDates,
  getTeamDay,
  getTeamWeek,
  listMyDailyUpdates,
  saveDailyUpdate,
  toDailyUpdate,
} from './service'
import { HISTORY_LIMIT } from './days'

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'u-1',
  user_id: 'user-1',
  work_date: '2026-12-04',
  status: 'posted',
  done: 'Took the morning batch',
  next_plan: '',
  blockers: '',
  activity: { attendanceMarks: 4 },
  acknowledged_by_name: null,
  acknowledged_at: null,
  created_at: '2026-12-04T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
  daily_update_replies: [
    { id: 'r-2', author_id: 'm-1', author_name: 'Mod', body: 'Second', created_at: '2026-12-04T12:00:00Z' },
    { id: 'r-1', author_id: null, author_name: 'Gone', body: 'First', created_at: '2026-12-04T11:00:00Z' },
  ],
  ...overrides,
})

/** A chainable query that records its calls and resolves to `result`. */
function query(result: unknown) {
  const q: any = { calls: [] as unknown[][] }
  for (const m of ['select', 'eq', 'in', 'is', 'gte', 'lte', 'order', 'limit']) {
    q[m] = vi.fn((...args: unknown[]) => {
      q.calls.push([m, ...args])
      return q
    })
  }
  q.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject)
  return q
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.profile = { id: 'user-1', role: 'staff', fullName: 'Asha' }
})

describe('toDailyUpdate', () => {
  it('shapes a row, oldest reply first, and reads leave and missing fields safely', () => {
    const update = toDailyUpdate(row())
    expect(update).toMatchObject({ id: 'u-1', status: 'posted', activity: { attendanceMarks: 4 } })
    expect(update.replies.map((r) => r.body)).toEqual(['First', 'Second'])
    expect(update.replies[0].authorId).toBeNull()
    expect(
      toDailyUpdate(row({ status: 'leave', done: null, next_plan: null, blockers: null, daily_update_replies: null })),
    ).toMatchObject({ status: 'leave', done: '', nextPlan: '', blockers: '', replies: [] })
  })
})

describe('reading', () => {
  it('lists only the signed-in person’s own updates, newest first', async () => {
    const q = query({ data: [row()], error: null })
    mocks.from.mockReturnValue(q)
    await expect(listMyDailyUpdates()).resolves.toHaveLength(1)
    expect(mocks.from).toHaveBeenCalledWith('daily_updates')
    expect(q.calls).toContainEqual(['eq', 'user_id', 'user-1'])
    expect(q.calls).toContainEqual(['order', 'work_date', { ascending: false }])
    // The history screen shows these a few at a time, so it loads well beyond the old 30.
    expect(q.calls).toContainEqual(['limit', HISTORY_LIMIT])
    mocks.from.mockReturnValue(query({ data: null, error: new Error('down') }))
    await expect(listMyDailyUpdates()).rejects.toThrow('Could not load your daily updates.')
  })

  it('reads the day’s activity for the draft', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: { studentsAdded: 2 }, error: null })
    await expect(getMyActivity('2026-12-04')).resolves.toMatchObject({ studentsAdded: 2, attendanceMarks: 0 })
    expect(mocks.rpc).toHaveBeenCalledWith('my_daily_activity', { p_work_date: '2026-12-04' })
    mocks.rpc.mockResolvedValueOnce({ data: null, error: new Error('down') })
    await expect(getMyActivity('2026-12-04')).rejects.toThrow('Could not load your activity')
  })

  it('shows managers everyone on the team, with or without an update', async () => {
    mocks.profile = { id: 'm-1', role: 'moderator', fullName: 'Mod' }
    const people = query({
      data: [
        { id: 'user-1', full_name: 'Asha', role: 'staff' },
        { id: 'user-2', full_name: '  ', role: 'staff' },
      ],
      error: null,
    })
    const updates = query({ data: [row()], error: null })
    mocks.from.mockImplementation((table: string) => (table === 'profiles' ? people : updates))
    const team = await getTeamDay('2026-12-04')
    expect(team).toMatchObject([
      { userId: 'user-1', name: 'Asha', update: { id: 'u-1' } },
      { userId: 'user-2', name: 'Unnamed user', update: null },
    ])
    // Disabled and removed accounts are not on the team.
    expect(people.calls).toContainEqual(['is', 'disabled_at', null])
    expect(people.calls).toContainEqual(['is', 'removed_at', null])
    expect(updates.calls).toContainEqual(['gte', 'work_date', '2026-12-04'])
    expect(updates.calls).toContainEqual(['lte', 'work_date', '2026-12-04'])
  })

  it('gives managers each person’s updates for the week, by day', async () => {
    mocks.profile = { id: 'm-1', role: 'moderator', fullName: 'Mod' }
    const people = query({
      data: [
        { id: 'user-1', full_name: 'Asha', role: 'staff' },
        { id: 'user-2', full_name: 'Ravi', role: 'staff' },
      ],
      error: null,
    })
    const updates = query({
      data: [row(), row({ id: 'u-2', work_date: '2026-12-01' }), row({ id: 'u-3', user_id: 'user-2' })],
      error: null,
    })
    mocks.from.mockImplementation((table: string) => (table === 'profiles' ? people : updates))
    const week = await getTeamWeek(['2026-12-05', '2026-11-30', '2026-12-01'])
    expect(updates.calls).toContainEqual(['gte', 'work_date', '2026-11-30'])
    expect(updates.calls).toContainEqual(['lte', 'work_date', '2026-12-05'])
    expect(Object.keys(week[0].updates).sort()).toEqual(['2026-12-01', '2026-12-04'])
    expect(week[1].updates['2026-12-04'].id).toBe('u-3')
  })

  it('reads which days the signed-in person has an update for', async () => {
    const q = query({ data: [{ work_date: '2026-12-04' }], error: null })
    mocks.from.mockReturnValue(q)
    await expect(getMyUpdateDates(['2026-12-04', '2026-12-05'])).resolves.toEqual(new Set(['2026-12-04']))
    expect(q.calls).toContainEqual(['eq', 'user_id', 'user-1'])
    expect(q.calls).toContainEqual(['in', 'work_date', ['2026-12-04', '2026-12-05']])
    mocks.from.mockReturnValue(query({ data: null, error: new Error('down') }))
    await expect(getMyUpdateDates(['2026-12-04'])).rejects.toThrow('Could not load your daily updates.')
  })

  it('refuses the team view to staff and reports load failures', async () => {
    await expect(getTeamDay('2026-12-04')).rejects.toThrow('Only admins and moderators')
    mocks.profile = { id: 'a-1', role: 'admin', fullName: 'Admin' }
    mocks.from.mockReturnValue(query({ data: null, error: new Error('down') }))
    await expect(getTeamDay('2026-12-04')).rejects.toThrow("Could not load the team's updates.")
  })
})

describe('writing', () => {
  it('saves an update through the database function', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: row({ next_plan: 'Grade tests' }), error: null })
    const saved = await saveDailyUpdate({
      workDate: '2026-12-04',
      status: 'posted',
      done: 'Took the morning batch',
      nextPlan: 'Grade tests',
      blockers: '',
    })
    expect(saved.nextPlan).toBe('Grade tests')
    expect(mocks.rpc).toHaveBeenCalledWith('save_daily_update', {
      p_work_date: '2026-12-04',
      p_status: 'posted',
      p_done: 'Took the morning batch',
      p_next_plan: 'Grade tests',
      p_blockers: '',
    })
  })

  it.each([
    [{ code: '42501', message: 'no' }, 'You cannot do that with daily updates.'],
    [{ code: '22023', message: 'DAILY_UPDATE_LOCKED: x' }, 'That day is locked.'],
    [{ code: '22023', message: 'DAILY_UPDATE_EMPTY: x' }, 'Write what you did, or mark the day as leave.'],
    [{ code: '22023', message: 'DAILY_UPDATE_REPLY_LENGTH: x' }, 'A reply is 1 to 2000 characters.'],
    [{ code: 'P0002', message: 'DAILY_UPDATE_NOT_FOUND: x' }, 'That update was not found.'],
    [{ code: 'XX000', message: 'boom' }, 'Could not save the daily update.'],
  ])('turns the database refusal %j into a clear message', async (error, message) => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error })
    await expect(
      saveDailyUpdate({ workDate: '2026-12-01', status: 'posted', done: 'x', nextPlan: '', blockers: '' }),
    ).rejects.toThrow(message)
  })

  it('acknowledges and replies through the database functions', async () => {
    mocks.rpc.mockResolvedValue({ data: {}, error: null })
    await acknowledgeDailyUpdate('u-1')
    await addDailyUpdateReply('u-1', 'Thanks')
    expect(mocks.rpc).toHaveBeenCalledWith('acknowledge_daily_update', { p_update_id: 'u-1' })
    expect(mocks.rpc).toHaveBeenCalledWith('add_daily_update_reply', { p_update_id: 'u-1', p_body: 'Thanks' })
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'DAILY_UPDATE_NOT_FOUND' } })
    await expect(acknowledgeDailyUpdate('u-9')).rejects.toThrow('not found')
    await expect(addDailyUpdateReply('u-9', 'x')).rejects.toThrow('not found')
  })
})
