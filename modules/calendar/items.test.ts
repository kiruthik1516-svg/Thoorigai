import { describe, expect, it } from 'vitest'
import { buildItems, chipParts, comingUp, glanceTiles } from './items'
import type { CalendarData, CalendarEvent } from './types'

const event = (over: Partial<CalendarEvent> & { id: string }): CalendarEvent => ({
  kind: 'event',
  title: over.id,
  startDate: '2027-01-12',
  endDate: '2027-01-12',
  halfDay: false,
  closesClasses: false,
  userId: null,
  personName: null,
  note: '',
  ...over,
})

const data = (over: Partial<CalendarData> = {}): CalendarData => ({
  weeklyOff: [{ weekday: 7, weeks: null }],
  events: [],
  leave: [],
  batches: [],
  ...over,
})

describe('items from stored events', () => {
  it('names leave after the person and says what a holiday does to classes', () => {
    const items = buildItems(
      data({
        events: [
          event({
            id: 'l',
            kind: 'leave',
            userId: 'u1',
            personName: 'Priya Raman',
            startDate: '2027-01-06',
            endDate: '2027-01-07',
          }),
          event({ id: 'h', kind: 'holiday', title: 'Republic Day', closesClasses: true }),
          event({ id: 'r', kind: 'holiday', title: 'Local day', closesClasses: false }),
          event({ id: 'half', kind: 'closed', title: 'Closes at 1 pm', halfDay: true }),
        ],
      }),
    )
    const byId = Object.fromEntries(items.map((i) => [i.eventId, i]))
    expect(byId.l).toMatchObject({ title: 'Priya Raman on leave', detail: 'Leave' })
    expect(byId.h.detail).toBe('Public holiday · classes closed')
    expect(byId.r.detail).toBe('Public holiday · classes run')
    expect(byId.half.detail).toBe('Office closed · half day')
  })
})

describe('leave marked in Daily updates', () => {
  const mark = (userId: string, date: string) => ({ userId, personName: 'Meena Kumar', date })

  it('joins consecutive days into one bar, across a Sunday', () => {
    const items = buildItems(
      data({ leave: [mark('u2', '2027-01-08'), mark('u2', '2027-01-09'), mark('u2', '2027-01-11')] }),
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      start: '2027-01-08',
      end: '2027-01-11',
      eventId: null,
      detail: 'Leave · marked in Daily updates',
    })
  })

  it('keeps a gap on a working day as two bars, and two people as two bars', () => {
    const items = buildItems(
      data({ leave: [mark('u2', '2027-01-12'), mark('u2', '2027-01-14'), mark('u3', '2027-01-12')] }),
    )
    expect(items).toHaveLength(3)
  })

  it('does not draw a day twice when the calendar already has that person on leave', () => {
    const items = buildItems(
      data({
        events: [
          event({
            id: 'l',
            kind: 'leave',
            userId: 'u2',
            personName: 'Meena Kumar',
            startDate: '2027-01-12',
            endDate: '2027-01-13',
          }),
        ],
        leave: [mark('u2', '2027-01-12'), mark('u2', '2027-01-13'), mark('u2', '2027-01-14')],
      }),
    )
    const daily = items.filter((i) => i.eventId === null)
    expect(daily).toHaveLength(1)
    expect(daily[0]).toMatchObject({ start: '2027-01-14', end: '2027-01-14' })
  })
})

describe('batches', () => {
  it('says which course starts or ends and how many students', () => {
    const items = buildItems(
      data({
        batches: [
          { kind: 'start', date: '2027-01-04', course: 'Python', batch: 'Batch 3', students: 8 },
          { kind: 'end', date: '2027-02-04', course: 'Gen AI', batch: null, students: 1 },
        ],
      }),
    )
    expect(items[0]).toMatchObject({
      kind: 'batch',
      title: 'Python starts',
      detail: 'Batch starts · 8 students · Batch 3',
    })
    expect(items[1]).toMatchObject({ title: 'Gen AI ends', detail: 'Batch ends · 1 student' })
  })
})

describe('at-a-glance tiles', () => {
  const today = '2026-12-23'

  it('finds the next whole-day holiday or closure, starting today if one is under way', () => {
    const d = data({
      events: [
        event({
          id: 'half',
          kind: 'closed',
          title: 'Half',
          halfDay: true,
          startDate: '2026-12-24',
          endDate: '2026-12-24',
        }),
        event({ id: 'xmas', kind: 'holiday', title: 'Christmas', startDate: '2026-12-25', endDate: '2026-12-25' }),
        event({ id: 'past', kind: 'holiday', title: 'Past', startDate: '2026-11-01', endDate: '2026-11-01' }),
      ],
    })
    expect(glanceTiles(d, buildItems(d), today)[0]).toEqual({
      id: 'next-holiday',
      title: 'Christmas',
      date: '2026-12-25',
    })
    const underway = data({
      events: [event({ id: 'c', kind: 'closed', title: 'Shut', startDate: '2026-12-22', endDate: '2026-12-24' })],
    })
    expect(glanceTiles(underway, buildItems(underway), today)[0]).toEqual({
      id: 'next-holiday',
      title: 'Shut',
      date: today,
    })
    expect(glanceTiles(data(), [], today)[0]).toEqual({ id: 'next-holiday', title: null, date: null })
  })

  it('lists who is out today', () => {
    const d = data({ leave: [{ userId: 'u1', personName: 'Karthik S', date: today }] })
    expect(glanceTiles(d, buildItems(d), today)[1]).toEqual({ id: 'out-today', names: ['Karthik S'] })
  })

  it('counts working days left this month without Sundays and holidays', () => {
    // 23 Dec 2026 is a Wednesday. 23-31 Dec is nine days: Sunday 27 is off, the 25th is a holiday.
    const d = data({ events: [event({ id: 'x', kind: 'holiday', startDate: '2026-12-25', endDate: '2026-12-25' })] })
    expect(glanceTiles(d, buildItems(d), today)[2]).toEqual({ id: 'working-days', left: 7 })
  })
})

describe('coming up', () => {
  it('lists what is still ahead, soonest first, with the things that stop the day first', () => {
    const d = data({
      events: [
        event({ id: 'a', kind: 'event', title: 'Review', startDate: '2026-12-30', endDate: '2026-12-30' }),
        event({ id: 'b', kind: 'holiday', title: 'Christmas', startDate: '2026-12-25', endDate: '2026-12-25' }),
        event({ id: 'old', kind: 'holiday', title: 'Old', startDate: '2026-12-01', endDate: '2026-12-01' }),
      ],
    })
    expect(comingUp(buildItems(d), '2026-12-23').map((e) => e.item.title)).toEqual(['Christmas', 'Review'])
  })

  it('makes one line of the same thing on the same day, with how many there are', () => {
    // Two batches of one course end on 31 Dec; another course ends the same day, and one starts the next day.
    const d = data({
      batches: [
        { kind: 'end', date: '2026-12-31', course: 'Elite Course', batch: 'B1', students: 4 },
        { kind: 'end', date: '2026-12-31', course: 'Elite Course', batch: 'B2', students: 3 },
        { kind: 'end', date: '2026-12-31', course: 'Python', batch: null, students: 5 },
        { kind: 'start', date: '2027-01-02', course: 'Elite Course', batch: 'B3', students: 6 },
      ],
    })
    const entries = comingUp(buildItems(d), '2026-12-23')
    expect(entries.map((e) => [e.item.title, e.count])).toEqual([
      ['Elite Course ends', 2],
      ['Python ends', 1],
      ['Elite Course starts', 1],
    ])
  })

  it('lets the limit count lines, not the entries inside them', () => {
    const batches = Array.from({ length: 8 }, (_, i) => ({
      kind: 'end' as const,
      date: '2026-12-31',
      course: 'Elite Course',
      batch: `B${i}`,
      students: 2,
    }))
    const d = data({
      batches,
      events: [event({ id: 'r', kind: 'event', title: 'Review', startDate: '2027-01-05', endDate: '2027-01-05' })],
    })
    expect(comingUp(buildItems(d), '2026-12-23', 2).map((e) => e.item.title)).toEqual(['Elite Course ends', 'Review'])
  })
})

describe('the words on a month-cell bar', () => {
  const parts = (over: Partial<CalendarEvent> & { id: string }) =>
    chipParts(buildItems(data({ events: [event(over)] }))[0])

  it('puts a short word for the kind in front of a name, and keeps the whole title for the tooltip', () => {
    expect(parts({ id: 'h', kind: 'holiday', title: 'Republic Day', closesClasses: true })).toEqual({
      prefix: 'Holiday',
      name: 'Republic Day',
      tooltip: 'Republic Day · Public holiday · classes closed',
    })
    expect(parts({ id: 'e', kind: 'event', title: 'Year-end review' })).toMatchObject({
      prefix: 'Event',
      name: 'Year-end review',
    })
    expect(
      parts({
        id: 'l',
        kind: 'leave',
        userId: 'u1',
        personName: 'Priya Raman',
        startDate: '2027-01-12',
        endDate: '2027-01-14',
      }),
    ).toEqual({ prefix: 'Leave', name: 'Priya', tooltip: 'Priya Raman on leave · 12–14 Jan' })
  })

  it('says Closed for an office closure without repeating it, and Half day for a half day', () => {
    expect(parts({ id: 'c', kind: 'closed', title: 'Office closed for maintenance' })).toMatchObject({
      prefix: 'Closed',
      name: 'maintenance',
    })
    expect(parts({ id: 'c2', kind: 'closed', title: 'Water cut' })).toMatchObject({
      prefix: 'Closed',
      name: 'Water cut',
    })
    expect(parts({ id: 'c3', kind: 'closed', title: 'Closes at 1 pm', halfDay: true })).toMatchObject({
      prefix: 'Half day',
      name: 'Closes at 1 pm',
    })
  })

  it('shortens a course name and says whether the batch starts or ends', () => {
    const d = data({
      batches: [
        { kind: 'end', date: '2026-12-31', course: 'Professional Course', batch: 'B1', students: 4 },
        { kind: 'start', date: '2027-01-02', course: 'Gen-AI', batch: null, students: 1 },
      ],
    })
    const [ends, starts] = buildItems(d).map(chipParts)
    expect(ends).toEqual({
      prefix: 'Ends',
      name: 'Professional',
      tooltip: 'Professional Course ends · 4 students · B1',
    })
    expect(starts).toEqual({ prefix: 'Starts', name: 'Gen-AI', tooltip: 'Gen-AI starts · 1 student' })
  })
})
