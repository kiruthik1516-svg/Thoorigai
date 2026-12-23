import { describe, expect, it } from 'vitest'
import { parseCalendar, parseClassClosures, parseWorkingCalendar } from './parse'

const sample = {
  weeklyOff: [{ weekday: 7, weeks: null }],
  events: [
    {
      id: 'e1',
      kind: 'holiday',
      title: 'Republic Day',
      startDate: '2027-01-26',
      endDate: '2027-01-26',
      halfDay: false,
      closesClasses: true,
      userId: null,
      personName: null,
      note: '',
    },
  ],
  leave: [{ userId: 'u1', personName: 'Priya', date: '2027-01-12' }],
  batches: [{ kind: 'start', date: '2027-01-04', course: 'Python', batch: null, students: 8 }],
}

describe('parseCalendar', () => {
  it('reads what get_calendar returns', () => {
    const data = parseCalendar(sample)
    expect(data.events[0].title).toBe('Republic Day')
    expect(data.batches[0].batch).toBeNull()
  })

  it('fills a missing batch name with null', () => {
    const { batch: _batch, ...rest } = sample.batches[0]
    void _batch
    expect(parseCalendar({ ...sample, batches: [rest] }).batches[0].batch).toBeNull()
  })

  it('refuses a shape it does not know, so a mismatch shows up as an error and not as a blank calendar', () => {
    expect(() => parseCalendar({ ...sample, events: [{ ...sample.events[0], kind: 'party' }] })).toThrow()
    expect(() => parseCalendar({ ...sample, leave: [{ userId: 'u1', date: 'soon' }] })).toThrow()
    expect(() => parseCalendar(null)).toThrow()
  })
})

describe('parseWorkingCalendar', () => {
  const raw = {
    offDays: [
      { date: '2027-01-14', reason: 'holiday', title: 'Pongal' },
      { date: '2027-01-17', reason: 'weekly-off', title: null },
    ],
    leave: [
      { userId: 'u1', date: '2027-02-08' },
      { userId: 'u2', date: '2027-02-08' },
      { userId: 'u1', date: '2027-02-09' },
    ],
  }

  it('keys the days off, and the people on leave, by date', () => {
    expect(parseWorkingCalendar(raw)).toEqual({
      offDays: {
        '2027-01-14': { reason: 'holiday', title: 'Pongal' },
        '2027-01-17': { reason: 'weekly-off', title: null },
      },
      leave: { '2027-02-08': ['u1', 'u2'], '2027-02-09': ['u1'] },
    })
  })

  it('reads an empty answer', () => {
    expect(parseWorkingCalendar({ offDays: [], leave: [] })).toEqual({ offDays: {}, leave: {} })
  })

  it('refuses a shape it does not know', () => {
    expect(() =>
      parseWorkingCalendar({ ...raw, offDays: [{ date: '2027-01-14', reason: 'party', title: null }] }),
    ).toThrow()
    expect(() => parseWorkingCalendar({ offDays: [] })).toThrow()
    expect(() => parseWorkingCalendar(null)).toThrow()
  })
})

describe('parseClassClosures', () => {
  it('reads the closed days with their names', () => {
    expect(parseClassClosures([{ date: '2027-01-14', title: 'Pongal' }])).toEqual([
      { date: '2027-01-14', title: 'Pongal' },
    ])
    expect(parseClassClosures([])).toEqual([])
  })

  it('refuses a shape it does not know, so a mismatch is loud', () => {
    expect(() => parseClassClosures({ date: '2027-01-14' })).toThrow()
    expect(() => parseClassClosures([{ date: '14/01/2027', title: 'Pongal' }])).toThrow()
    expect(() => parseClassClosures([{ date: '2027-01-14' }])).toThrow()
  })
})
