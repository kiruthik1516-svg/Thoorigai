import { describe, expect, it } from 'vitest'
import { buildItems } from './items'
import { countHits, jumpDate, searchItems } from './search'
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

const data: CalendarData = {
  weeklyOff: [{ weekday: 7, weeks: null }],
  events: [
    event({
      id: 'rd',
      kind: 'holiday',
      title: 'Republic Day',
      startDate: '2027-01-26',
      endDate: '2027-01-26',
      closesClasses: true,
    }),
    event({
      id: 'pongal',
      kind: 'holiday',
      title: 'Pongal',
      startDate: '2027-01-14',
      endDate: '2027-01-17',
      closesClasses: true,
    }),
    event({ id: 'old', kind: 'holiday', title: 'Old holiday', startDate: '2026-11-01', endDate: '2026-11-01' }),
    event({
      id: 'l',
      kind: 'leave',
      title: 'On leave',
      userId: 'u1',
      personName: 'Priya Raman',
      startDate: '2027-01-06',
      endDate: '2027-01-07',
    }),
    event({ id: 'review', kind: 'event', title: 'Year-end review', startDate: '2027-01-20', endDate: '2027-01-20' }),
  ],
  leave: [],
  batches: [
    { kind: 'end', date: '2027-01-30', course: 'Elite Course', batch: 'B1', students: 4 },
    { kind: 'end', date: '2027-01-30', course: 'Elite Course', batch: 'B2', students: 3 },
    { kind: 'start', date: '2027-02-01', course: 'Python', batch: null, students: 8 },
  ],
}
const items = buildItems(data)
const today = '2027-01-10'
const titles = (query: string) => searchItems(items, query, today).map((hit) => hit.item.title)

describe('searching the calendar', () => {
  it('finds nothing for an empty search, so the list never opens as everything', () => {
    expect(searchItems(items, '', today)).toEqual([])
    expect(searchItems(items, '   ', today)).toEqual([])
  })

  it('finds part of a name in any case, and a person by their name', () => {
    expect(titles('REPUB')).toEqual(['Republic Day'])
    expect(titles('priya')).toEqual(['Priya Raman on leave'])
    expect(titles('raman leave')).toEqual(['Priya Raman on leave'])
  })

  it('needs every word, in any order, and finds the kind and the course', () => {
    expect(titles('day republic')).toEqual(['Republic Day'])
    expect(titles('republic leave')).toEqual([])
    expect(titles('holiday')).toEqual(expect.arrayContaining(['Pongal', 'Republic Day', 'Old holiday']))
    expect(titles('elite')).toEqual(['Elite Course ends'])
  })

  it('lists what is still ahead soonest first, then what has passed, latest first', () => {
    expect(titles('holiday')).toEqual(['Pongal', 'Republic Day', 'Old holiday'])
    const past = buildItems({
      ...data,
      events: [
        event({ id: 'a', title: 'Alpha review', startDate: '2026-12-01', endDate: '2026-12-01' }),
        event({ id: 'b', title: 'Beta review', startDate: '2026-12-20', endDate: '2026-12-20' }),
      ],
    })
    expect(searchItems(past, 'review', today).map((hit) => hit.item.title)).toEqual(['Beta review', 'Alpha review'])
  })

  it('makes one hit of the same thing on the same day, with how many there are', () => {
    const hits = searchItems(items, 'elite', today)
    expect(hits).toHaveLength(1)
    expect(hits[0].count).toBe(2)
  })

  it('keeps to the limit and says how many there are in all', () => {
    expect(searchItems(items, 'holiday', today, 2)).toHaveLength(2)
    expect(countHits(items, 'holiday', today)).toBe(3)
  })
})

describe('where a hit takes you', () => {
  it('goes to today when the entry covers it, and to the start day otherwise', () => {
    const pongal = items.find((item) => item.title === 'Pongal')!
    expect(jumpDate(pongal, '2027-01-15')).toBe('2027-01-15')
    expect(jumpDate(pongal, '2027-01-10')).toBe('2027-01-14')
    expect(jumpDate(pongal, '2027-02-20')).toBe('2027-01-14')
  })
})
