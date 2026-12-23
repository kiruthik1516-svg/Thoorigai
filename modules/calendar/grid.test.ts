import { describe, expect, it } from 'vitest'
import {
  agendaDays,
  assignLanes,
  barsOn,
  itemsOn,
  keyTarget,
  monthGrid,
  shiftMonth,
  weekDays,
  weekKeyTarget,
  yearMonths,
} from './grid'
import type { CalendarItem } from './types'

const item = (over: Partial<CalendarItem> & { key: string }): CalendarItem => ({
  kind: 'event',
  title: over.key,
  start: '2027-01-12',
  end: '2027-01-12',
  halfDay: false,
  closesClasses: false,
  note: '',
  detail: '',
  eventId: null,
  userId: null,
  ...over,
})

describe('month grid', () => {
  it('covers the month in whole Monday-to-Sunday weeks', () => {
    const weeks = monthGrid('2027-01-15')
    expect(weeks).toHaveLength(5)
    expect(weeks[0][0]).toBe('2026-12-28')
    expect(weeks[0][4]).toBe('2027-01-01')
    expect(weeks[4][6]).toBe('2027-01-31')
    expect(weeks.every((week) => week.length === 7)).toBe(true)
  })

  it('uses six rows when the month needs them and four when it fits', () => {
    expect(monthGrid('2026-08-10')).toHaveLength(6)
    expect(monthGrid('2027-02-10')).toHaveLength(4)
  })
})

describe('shifting a month', () => {
  it('keeps the day, or the last day of a shorter month', () => {
    expect(shiftMonth('2027-01-15', 1)).toBe('2027-02-15')
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2028-01-31', 1)).toBe('2028-02-29')
    expect(shiftMonth('2027-01-15', -1)).toBe('2026-12-15')
    expect(shiftMonth('2027-03-31', 12)).toBe('2028-03-31')
  })
})

describe('keyboard movement', () => {
  const from = '2027-01-13' // a Wednesday

  it.each([
    ['ArrowLeft', false, '2027-01-12'],
    ['ArrowRight', false, '2027-01-14'],
    ['ArrowUp', false, '2027-01-06'],
    ['ArrowDown', false, '2027-01-20'],
    ['Home', false, '2027-01-11'],
    ['End', false, '2027-01-17'],
    ['PageUp', false, '2026-12-13'],
    ['PageDown', false, '2027-02-13'],
    ['PageUp', true, '2026-01-13'],
    ['PageDown', true, '2028-01-13'],
  ] as const)('%s (shift: %s) goes to %s', (key, shift, expected) => {
    expect(keyTarget(key, shift, from)).toBe(expected)
  })

  it('leaves other keys alone', () => {
    expect(keyTarget('Enter', false, from)).toBeNull()
    expect(keyTarget('a', false, from)).toBeNull()
  })
})

describe('lanes', () => {
  it('puts overlapping items in different rows and lets later ones reuse a free row', () => {
    const a = item({ key: 'a', start: '2027-01-12', end: '2027-01-14' })
    const b = item({ key: 'b', start: '2027-01-13', end: '2027-01-13' })
    const c = item({ key: 'c', start: '2027-01-15', end: '2027-01-15' })
    const lanes = assignLanes([c, b, a])
    expect(lanes.get('a')).toBe(0)
    expect(lanes.get('b')).toBe(1)
    expect(lanes.get('c')).toBe(0)
  })

  it('keeps a multi-day bar in one row on every day', () => {
    const long = item({ key: 'long', kind: 'leave', start: '2027-01-12', end: '2027-01-14' })
    const short = item({ key: 'short', kind: 'holiday', start: '2027-01-13', end: '2027-01-13' })
    const lanes = assignLanes([long, short])
    const rows = ['2027-01-12', '2027-01-13', '2027-01-14'].map((d) =>
      barsOn(d, [long, short], lanes).slots.findIndex((slot) => slot?.item.key === 'long'),
    )
    expect(new Set(rows).size).toBe(1)
  })
})

describe('bars on a day', () => {
  const run = item({ key: 'run', kind: 'leave', start: '2027-01-14', end: '2027-01-19' })
  const lanes = assignLanes([run])

  it('labels the first day, and the first day of each week row, and joins the days between', () => {
    const thursday = barsOn('2027-01-14', [run], lanes).slots[0]!
    expect(thursday).toMatchObject({ label: true, joinsLeft: false, joinsRight: true })
    const friday = barsOn('2027-01-15', [run], lanes).slots[0]!
    expect(friday).toMatchObject({ label: false, joinsLeft: true, joinsRight: true })
    const sunday = barsOn('2027-01-17', [run], lanes).slots[0]!
    expect(sunday).toMatchObject({ joinsLeft: true, joinsRight: false })
    const monday = barsOn('2027-01-18', [run], lanes).slots[0]!
    expect(monday).toMatchObject({ label: true, joinsLeft: false, joinsRight: true })
    const tuesday = barsOn('2027-01-19', [run], lanes).slots[0]!
    expect(tuesday).toMatchObject({ label: false, joinsLeft: true, joinsRight: false })
  })

  it('labels the 1st of a month even in the middle of a run', () => {
    const across = item({ key: 'across', start: '2026-12-29', end: '2027-01-03' })
    const slot = barsOn('2027-01-01', [across], assignLanes([across])).slots[0]!
    expect(slot.label).toBe(true)
  })

  it('counts what does not fit under "more" and keeps empty rows so bars stay aligned', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((key) => item({ key }))
    const all = assignLanes(many)
    const bars = barsOn('2027-01-12', many, all, 3)
    expect(bars.slots).toHaveLength(3)
    expect(bars.more).toBe(2)

    const gap = item({ key: 'gap', start: '2027-01-13', end: '2027-01-13' })
    const first = item({ key: 'first', start: '2027-01-12', end: '2027-01-13' })
    const lanes2 = assignLanes([first, gap])
    const day = barsOn('2027-01-13', [first, gap], lanes2)
    expect(day.slots.map((s) => s?.item.key)).toEqual(['first', 'gap'])
    const other = barsOn('2027-01-12', [first, gap], lanes2)
    expect(other.slots).toHaveLength(1)
  })
})

describe('items on a day', () => {
  it('lists what stops the day first', () => {
    const list = [
      item({ key: 'party', kind: 'event' }),
      item({ key: 'batch', kind: 'batch' }),
      item({ key: 'holiday', kind: 'holiday' }),
      item({ key: 'leave', kind: 'leave' }),
    ]
    expect(itemsOn('2027-01-12', list).map((i) => i.key)).toEqual(['holiday', 'leave', 'party', 'batch'])
    expect(itemsOn('2027-01-13', list)).toEqual([])
  })
})

describe('agenda days', () => {
  it('lists a multi-day entry once, on the day it starts, so a week of leave is one line', () => {
    const week = item({ key: 'week', kind: 'leave', start: '2027-01-12', end: '2027-01-18' })
    const single = item({ key: 'single', kind: 'holiday', start: '2027-01-13', end: '2027-01-13' })
    expect(agendaDays('2027-01-20', [week, single]).map((d) => [d.day, d.rows.map((r) => r.key)])).toEqual([
      ['2027-01-12', ['week']],
      ['2027-01-13', ['single']],
    ])
  })

  it('puts an entry that began in an earlier month on the 1st, and leaves out other months', () => {
    const across = item({ key: 'across', start: '2026-12-29', end: '2027-01-03' })
    const next = item({ key: 'next', start: '2027-02-01', end: '2027-02-01' })
    const before = item({ key: 'before', start: '2026-12-01', end: '2026-12-02' })
    expect(agendaDays('2027-01-15', [across, next, before]).map((d) => d.day)).toEqual(['2027-01-01'])
  })

  it('orders the day by what stops it first', () => {
    const rows = [
      item({ key: 'e', kind: 'event' }),
      item({ key: 'h', kind: 'holiday' }),
      item({ key: 'b', kind: 'batch' }),
    ]
    const day = agendaDays(
      '2027-01-20',
      rows.map((r) => ({ ...r, start: '2027-01-12', end: '2027-01-12' })),
    )
    expect(day[0].rows.map((r) => r.key)).toEqual(['h', 'e', 'b'])
  })
})

describe('year view', () => {
  it('has twelve months, each starting on the right weekday', () => {
    const months = yearMonths(2027)
    expect(months).toHaveLength(12)
    // 1 January 2027 is a Friday: four blanks (Mon-Thu).
    expect(months[0].blanks).toBe(4)
    expect(months[0].days).toHaveLength(31)
    expect(months[1].days).toHaveLength(28)
    expect(yearMonths(2028)[1].days).toHaveLength(29)
  })
})

describe('the week view', () => {
  it('is the seven days, Monday to Sunday, around a date, across a month and a year', () => {
    expect(weekDays('2027-01-13')).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ])
    expect(weekDays('2027-01-03')[0]).toBe('2026-12-28') // a Sunday belongs to the week before it
    expect(weekDays('2027-01-03')[6]).toBe('2027-01-03')
  })

  it('moves by a week with Page Up and Page Down, and by a month with Shift, and keeps the arrows', () => {
    expect(weekKeyTarget('PageDown', false, '2027-01-13')).toBe('2027-01-20')
    expect(weekKeyTarget('PageUp', false, '2027-01-13')).toBe('2027-01-06')
    expect(weekKeyTarget('PageDown', true, '2027-01-13')).toBe('2027-02-13')
    expect(weekKeyTarget('PageUp', true, '2027-01-31')).toBe('2026-12-31')
    expect(weekKeyTarget('ArrowRight', false, '2027-01-13')).toBe('2027-01-14')
    expect(weekKeyTarget('ArrowDown', false, '2027-01-13')).toBe('2027-01-20')
    expect(weekKeyTarget('Home', false, '2027-01-13')).toBe('2027-01-11')
    expect(weekKeyTarget('a', false, '2027-01-13')).toBeNull()
  })
})
