import { describe, expect, it } from 'vitest'
import { parseCalendar } from './parse'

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
