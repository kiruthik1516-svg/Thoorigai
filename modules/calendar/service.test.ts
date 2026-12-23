import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  profile: { id: 'user-1', role: 'admin', fullName: 'Asha' } as { id: string; role: string; fullName: string },
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: mocks.rpc, from: mocks.from }) }))
vi.mock('@/lib/auth/current-profile', () => ({ getCurrentProfile: async () => mocks.profile }))

import {
  deleteCalendarEvent,
  getCalendar,
  getClassClosures,
  getWorkingCalendar,
  listLeavePeople,
  saveCalendarEvent,
} from './service'
import type { CalendarEventInput } from './types'

const input = (over: Partial<CalendarEventInput> = {}): CalendarEventInput => ({
  kind: 'holiday',
  title: 'Republic Day',
  startDate: '2027-01-26',
  endDate: null,
  halfDay: false,
  closesClasses: true,
  userId: null,
  note: '',
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.profile = { id: 'user-1', role: 'admin', fullName: 'Asha' }
})

describe('getCalendar', () => {
  it('asks for the range and returns the checked shape', async () => {
    mocks.rpc.mockResolvedValue({ data: { weeklyOff: [], events: [], leave: [], batches: [] }, error: null })
    expect(await getCalendar('2027-01-01', '2027-12-31')).toEqual({ weeklyOff: [], events: [], leave: [], batches: [] })
    expect(mocks.rpc).toHaveBeenCalledWith('get_calendar', { p_from: '2027-01-01', p_to: '2027-12-31' })
  })

  it('fails with a plain message when the database errors or answers in a shape it does not know', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom', code: 'XX000' } })
    await expect(getCalendar('2027-01-01', '2027-12-31')).rejects.toThrow('Could not load the calendar.')
    mocks.rpc.mockResolvedValue({ data: { events: 'nope' }, error: null })
    await expect(getCalendar('2027-01-01', '2027-12-31')).rejects.toThrow('shape this version does not understand')
  })
})

describe('getWorkingCalendar', () => {
  it('asks for the days and returns them keyed by date', async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        offDays: [{ date: '2027-01-14', reason: 'holiday', title: 'Pongal' }],
        leave: [{ userId: 'u1', date: '2027-01-12' }],
      },
      error: null,
    })
    expect(await getWorkingCalendar('2027-01-11', '2027-01-16')).toEqual({
      offDays: { '2027-01-14': { reason: 'holiday', title: 'Pongal' } },
      leave: { '2027-01-12': ['u1'] },
    })
    expect(mocks.rpc).toHaveBeenCalledWith('get_working_calendar', { p_from: '2027-01-11', p_to: '2027-01-16' })
  })

  it('fails with a plain message, so a page can fall back to Sunday only', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom', code: 'XX000' } })
    await expect(getWorkingCalendar('2027-01-11', '2027-01-16')).rejects.toThrow('Could not load the working days.')
    mocks.rpc.mockResolvedValue({ data: { offDays: 'nope' }, error: null })
    await expect(getWorkingCalendar('2027-01-11', '2027-01-16')).rejects.toThrow(
      'shape this version does not understand',
    )
  })
})

describe('getClassClosures', () => {
  it('asks for the days and returns the closed ones', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ date: '2027-01-14', title: 'Pongal' }], error: null })
    expect(await getClassClosures('2027-01-01', '2027-01-31')).toEqual([{ date: '2027-01-14', title: 'Pongal' }])
    expect(mocks.rpc).toHaveBeenCalledWith('get_class_closures', { p_from: '2027-01-01', p_to: '2027-01-31' })
  })

  it('fails with a plain message, so a page can carry on without it', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom', code: 'XX000' } })
    await expect(getClassClosures('2027-01-01', '2027-01-31')).rejects.toThrow(
      'Could not load the days classes are closed.',
    )
    mocks.rpc.mockResolvedValue({ data: { date: 'nope' }, error: null })
    await expect(getClassClosures('2027-01-01', '2027-01-31')).rejects.toThrow('shape this version does not understand')
  })
})

describe('saveCalendarEvent', () => {
  it('adds with a null id, leaving optional arguments to the database defaults', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'e-1' }, error: null })
    expect(await saveCalendarEvent(input())).toEqual({ id: 'e-1' })
    expect(mocks.rpc).toHaveBeenCalledWith('save_calendar_event', {
      p_id: null,
      p_kind: 'holiday',
      p_title: 'Republic Day',
      p_start_date: '2027-01-26',
      p_end_date: undefined,
      p_half_day: false,
      p_closes_classes: true,
      p_user_id: undefined,
      p_note: '',
    })
  })

  it('changes an entry when given its id', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'e-1' }, error: null })
    await saveCalendarEvent(input({ id: 'e-1', endDate: '2027-01-27' }))
    expect(mocks.rpc).toHaveBeenCalledWith(
      'save_calendar_event',
      expect.objectContaining({ p_id: 'e-1', p_end_date: '2027-01-27' }),
    )
  })

  it('turns the database refusals into messages a person can act on', async () => {
    const refuse = (code: string, message: string) =>
      mocks.rpc.mockResolvedValue({ data: null, error: { code, message } })

    refuse('23505', 'CALENDAR_DUPLICATE: that is already on the calendar for that day.')
    await expect(saveCalendarEvent(input())).rejects.toMatchObject({
      status: 409,
      message: 'that is already on the calendar for that day.',
    })

    refuse('22023', 'CALENDAR_DATES: the end cannot be before the start, or more than a year after it.')
    await expect(saveCalendarEvent(input())).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('the end cannot be before the start'),
    })

    refuse('P0002', 'CALENDAR_NOT_FOUND: that calendar entry was not found.')
    await expect(saveCalendarEvent(input({ id: 'gone' }))).rejects.toMatchObject({ status: 404 })

    refuse('42501', 'Only admins and moderators change the calendar.')
    await expect(saveCalendarEvent(input())).rejects.toMatchObject({ status: 403 })

    refuse('XX000', 'relation "calendar_events" exploded')
    const failure = await saveCalendarEvent(input()).catch((error: Error) => error)
    expect(failure).toMatchObject({ status: 500 })
    expect((failure as Error).message).not.toContain('exploded')
  })

  it('refuses staff before it asks the database', async () => {
    mocks.profile = { id: 'user-2', role: 'staff', fullName: 'Ravi' }
    await expect(saveCalendarEvent(input())).rejects.toMatchObject({ status: 403 })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})

describe('deleteCalendarEvent', () => {
  it('removes by id and refuses staff', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await deleteCalendarEvent('e-1')
    expect(mocks.rpc).toHaveBeenCalledWith('delete_calendar_event', { p_id: 'e-1' })

    mocks.profile = { id: 'user-2', role: 'staff', fullName: 'Ravi' }
    await expect(deleteCalendarEvent('e-1')).rejects.toMatchObject({ status: 403 })
  })

  it('says so when the entry is already gone', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'CALENDAR_NOT_FOUND: x' } })
    await expect(deleteCalendarEvent('e-9')).rejects.toMatchObject({ status: 404 })
  })
})

describe('listLeavePeople', () => {
  it('gives staff nothing and managers everyone who can sign in', async () => {
    mocks.profile = { id: 'user-2', role: 'staff', fullName: 'Ravi' }
    expect(await listLeavePeople()).toEqual([])
    expect(mocks.from).not.toHaveBeenCalled()

    mocks.profile = { id: 'user-1', role: 'moderator', fullName: 'Asha' }
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'in', 'is', 'order']) q[m] = vi.fn(() => q)
    q.then = (resolve: (v: unknown) => unknown) =>
      Promise.resolve({
        data: [
          { id: 'p-1', full_name: ' Priya ' },
          { id: 'p-2', full_name: null },
        ],
        error: null,
      }).then(resolve)
    mocks.from.mockReturnValue(q)
    expect(await listLeavePeople()).toEqual([
      { userId: 'p-1', name: 'Priya' },
      { userId: 'p-2', name: 'Unnamed user' },
    ])
    expect(mocks.from).toHaveBeenCalledWith('profiles')
  })
})
