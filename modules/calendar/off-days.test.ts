import { describe, expect, it } from 'vitest'
import { dayStatus, isDayOff, isoWeekday, isWeeklyOff, weekdayOccurrence, workingDaysBetween } from './off-days'
import type { CalendarEvent, WeeklyOffRule } from './types'

const event = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e1',
  kind: 'holiday',
  title: 'Day',
  startDate: '2027-01-26',
  endDate: '2027-01-26',
  halfDay: false,
  closesClasses: true,
  userId: null,
  personName: null,
  note: '',
  ...over,
})

const SUNDAY: WeeklyOffRule[] = [{ weekday: 7, weeks: null }]

describe('weekdays', () => {
  it('numbers Monday 1 to Sunday 7', () => {
    expect(isoWeekday('2027-01-04')).toBe(1)
    expect(isoWeekday('2027-01-09')).toBe(6)
    expect(isoWeekday('2027-01-10')).toBe(7)
  })

  it('counts which occurrence of the weekday a date is', () => {
    expect(
      [1, 7, 8, 14, 15, 21, 22, 28, 29, 31].map((d) => weekdayOccurrence(`2027-01-${String(d).padStart(2, '0')}`)),
    ).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
  })
})

describe('weekly off', () => {
  it('is Sunday only by default', () => {
    expect(isWeeklyOff('2027-01-10')).toBe(true)
    expect(isWeeklyOff('2027-01-09')).toBe(false)
  })

  it('takes only the named Saturdays of a month', () => {
    const rules: WeeklyOffRule[] = [...SUNDAY, { weekday: 6, weeks: [2, 4] }]
    // January 2027 Saturdays: 2, 9, 16, 23, 30.
    expect(
      ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30'].map((d) => isWeeklyOff(d, rules)),
    ).toEqual([false, true, false, true, false])
  })
})

describe('day status', () => {
  it('is a working day when nothing stops it', () => {
    expect(dayStatus('2027-01-27', SUNDAY, [event({})])).toEqual({ state: 'working' })
  })

  it('names the holiday or closure that stops the day', () => {
    const holiday = event({})
    expect(dayStatus('2027-01-26', SUNDAY, [holiday])).toEqual({ state: 'holiday', event: holiday })
    const closed = event({ kind: 'closed', startDate: '2027-02-01', endDate: '2027-02-02' })
    expect(dayStatus('2027-02-02', SUNDAY, [closed]).state).toBe('closed')
  })

  it('puts a holiday ahead of the weekly off when both fall on the same day', () => {
    expect(dayStatus('2027-01-10', SUNDAY, [event({ startDate: '2027-01-10', endDate: '2027-01-10' })]).state).toBe(
      'holiday',
    )
    expect(dayStatus('2027-01-10', SUNDAY, []).state).toBe('weekly-off')
  })

  it('keeps a half day a working day', () => {
    const half = event({
      kind: 'closed',
      halfDay: true,
      closesClasses: false,
      startDate: '2027-01-27',
      endDate: '2027-01-27',
    })
    expect(dayStatus('2027-01-27', SUNDAY, [half])).toEqual({ state: 'half-day', event: half })
    expect(isDayOff('2027-01-27', SUNDAY, [half])).toBe(false)
  })

  it('ignores leave and events: they never stop the whole team', () => {
    const leave = event({ kind: 'leave', userId: 'u1', startDate: '2027-01-27', endDate: '2027-01-27' })
    const party = event({ kind: 'event', startDate: '2027-01-27', endDate: '2027-01-27' })
    expect(isDayOff('2027-01-27', SUNDAY, [leave, party])).toBe(false)
  })
})

describe('working days between two dates', () => {
  it('leaves out Sundays and holidays, and counts both ends', () => {
    // 4 Jan (Mon) to 10 Jan (Sun) is 6 working days; the 6th is a holiday.
    expect(workingDaysBetween('2027-01-04', '2027-01-10', SUNDAY, [])).toBe(6)
    expect(
      workingDaysBetween('2027-01-04', '2027-01-10', SUNDAY, [
        event({ startDate: '2027-01-06', endDate: '2027-01-06' }),
      ]),
    ).toBe(5)
  })
})
