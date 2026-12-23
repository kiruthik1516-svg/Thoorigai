import { describe, expect, it } from 'vitest'
import type { TeamMemberDay } from './types'
import {
  attentionDay,
  indiaHour,
  isWorkingDay,
  previousWorkingDay,
  summarizeTeamDay,
  updatePrompt,
  weekStart,
  workingWeek,
} from './days'

// Instants are written with their India offset. 7 Dec 2026 is a Monday.
const ist = (dateTime: string) => new Date(`${dateTime}+05:30`)

describe('working days', () => {
  it('treats Sunday as the only day off', () => {
    expect(isWorkingDay('2026-12-05')).toBe(true) // Saturday
    expect(isWorkingDay('2026-12-06')).toBe(false) // Sunday
    expect(isWorkingDay('2026-12-07')).toBe(true) // Monday
  })

  it('steps back over Sunday', () => {
    expect(previousWorkingDay('2026-12-07')).toBe('2026-12-05')
    expect(previousWorkingDay('2026-12-06')).toBe('2026-12-05')
    expect(previousWorkingDay('2026-12-09')).toBe('2026-12-08')
  })

  it('gives Monday to Saturday of a week', () => {
    expect(weekStart('2026-12-06')).toBe('2026-11-30')
    expect(weekStart('2026-12-07')).toBe('2026-12-07')
    expect(workingWeek('2026-12-10')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ])
  })

  it('reads the hour in India whatever the server clock says', () => {
    expect(indiaHour(new Date('2026-12-07T12:30:00Z'))).toBe(18)
    expect(indiaHour(ist('2026-12-07T00:15:00'))).toBe(0)
  })
})

describe('attentionDay', () => {
  it('reports on today once the 6 pm reminder has gone out', () => {
    expect(attentionDay(ist('2026-12-08T18:00:00'))).toBe('2026-12-08')
    expect(attentionDay(ist('2026-12-08T17:59:00'))).toBe('2026-12-07')
  })

  it('reports on Saturday through Sunday and Monday morning', () => {
    expect(attentionDay(ist('2026-12-06T19:00:00'))).toBe('2026-12-05')
    expect(attentionDay(ist('2026-12-07T09:00:00'))).toBe('2026-12-05')
  })
})

describe('summarizeTeamDay', () => {
  const member = (userId: string, update: Partial<TeamMemberDay['update']> | null): TeamMemberDay =>
    ({ userId, name: userId.toUpperCase(), role: 'staff', update }) as TeamMemberDay

  it('names who has not posted and counts updates the manager has not seen', () => {
    const summary = summarizeTeamDay(
      [
        member('a', null),
        member('b', { status: 'posted', acknowledgedAt: null }),
        member('c', { status: 'posted', acknowledgedAt: '2026-12-07T13:00:00Z' }),
        member('d', { status: 'leave', acknowledgedAt: null }),
        member('me', { status: 'posted', acknowledgedAt: null }),
      ],
      'me',
    )
    expect(summary).toEqual({ missing: ['A'], unseen: 1 })
  })
})

describe('updatePrompt', () => {
  it('asks for yesterday’s update first, while it can still be posted', () => {
    expect(updatePrompt(new Set(), ist('2026-12-08T09:00:00'))).toEqual({ kind: 'yesterday', date: '2026-12-07' })
  })

  it('does not ask for a Sunday', () => {
    expect(updatePrompt(new Set(), ist('2026-12-07T09:00:00'))).toBeNull()
    expect(updatePrompt(new Set(), ist('2026-12-06T19:00:00'))).toEqual({ kind: 'yesterday', date: '2026-12-05' })
    expect(updatePrompt(new Set(['2026-12-05']), ist('2026-12-06T19:00:00'))).toBeNull()
  })

  it('does not ask a new account about the day before it joined', () => {
    expect(updatePrompt(new Set(), ist('2026-12-08T09:00:00'), '2026-12-08')).toBeNull()
    expect(updatePrompt(new Set(), ist('2026-12-08T17:30:00'), '2026-12-08')).toEqual({
      kind: 'today',
      date: '2026-12-08',
    })
    expect(updatePrompt(new Set(), ist('2026-12-08T09:00:00'), '2026-12-07')).toEqual({
      kind: 'yesterday',
      date: '2026-12-07',
    })
  })

  it('asks for today’s update from 5 pm', () => {
    const posted = new Set(['2026-12-07'])
    expect(updatePrompt(posted, ist('2026-12-08T16:59:00'))).toBeNull()
    expect(updatePrompt(posted, ist('2026-12-08T17:00:00'))).toEqual({ kind: 'today', date: '2026-12-08' })
    expect(updatePrompt(new Set([...posted, '2026-12-08']), ist('2026-12-08T20:00:00'))).toBeNull()
  })
})

describe('days off from the team calendar', () => {
  // 8 Dec 2026 (Tuesday) is a public holiday, and 11 and 12 Dec (Friday and Saturday) are closed.
  const off = {
    '2026-12-08': { reason: 'holiday', title: 'Local festival' },
    '2026-12-11': { reason: 'closed', title: 'Water cut' },
    '2026-12-12': { reason: 'closed', title: 'Water cut' },
  } as const

  it('is not a working day when the calendar says the team is off', () => {
    expect(isWorkingDay('2026-12-08', off)).toBe(false)
    expect(isWorkingDay('2026-12-09', off)).toBe(true)
    expect(isWorkingDay('2026-12-12', off)).toBe(false) // a Saturday the office is closed
    expect(isWorkingDay('2026-12-19', off)).toBe(true) // every other Saturday works
  })

  it('keeps Sunday off even when the calendar sends nothing', () => {
    expect(isWorkingDay('2026-12-06', {})).toBe(false)
    expect(isWorkingDay('2026-12-06')).toBe(false)
  })

  it('steps back over a holiday as well as a Sunday', () => {
    expect(previousWorkingDay('2026-12-09', off)).toBe('2026-12-07')
    expect(previousWorkingDay('2026-12-14', off)).toBe('2026-12-10')
    expect(previousWorkingDay('2026-12-09')).toBe('2026-12-08') // without the calendar nothing changes
  })

  it('reports on the last working day when today is a holiday', () => {
    expect(attentionDay(ist('2026-12-08T19:00:00'), off)).toBe('2026-12-07')
    expect(attentionDay(ist('2026-12-09T09:00:00'), off)).toBe('2026-12-07')
    expect(attentionDay(ist('2026-12-09T19:00:00'), off)).toBe('2026-12-09')
  })

  it('does not count someone on leave on the calendar as missing', () => {
    const member = (userId: string, update: Partial<TeamMemberDay['update']> | null): TeamMemberDay =>
      ({ userId, name: userId.toUpperCase(), role: 'staff', update }) as TeamMemberDay
    const team = [member('a', null), member('b', null), member('me', null)]
    expect(summarizeTeamDay(team, 'me').missing).toEqual(['A', 'B', 'ME'])
    expect(summarizeTeamDay(team, 'me', ['b']).missing).toEqual(['A', 'ME'])
  })

  it('does not ask for the update of a holiday', () => {
    // 9 Dec at 9 am: yesterday (8 Dec) was a holiday.
    expect(updatePrompt(new Set(), ist('2026-12-09T09:00:00'), null, off)).toBeNull()
    // 8 Dec at 6 pm: today is a holiday.
    expect(updatePrompt(new Set(['2026-12-07']), ist('2026-12-08T18:00:00'), null, off)).toBeNull()
    // Without the calendar the same day still asks.
    expect(updatePrompt(new Set(['2026-12-07']), ist('2026-12-08T18:00:00'))).toEqual({
      kind: 'today',
      date: '2026-12-08',
    })
  })

  it('does not ask someone on leave on the calendar', () => {
    expect(updatePrompt(new Set(), ist('2026-12-09T09:00:00'), null, {}, ['2026-12-08'])).toBeNull()
    expect(updatePrompt(new Set(['2026-12-08']), ist('2026-12-09T18:00:00'), null, {}, ['2026-12-09'])).toBeNull()
    expect(updatePrompt(new Set(['2026-12-08']), ist('2026-12-09T18:00:00'), null, {}, ['2026-12-10'])).toEqual({
      kind: 'today',
      date: '2026-12-09',
    })
  })
})
