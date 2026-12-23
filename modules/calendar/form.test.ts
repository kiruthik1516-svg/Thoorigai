import { describe, expect, it } from 'vitest'
import { blankForm, effectsOf, formFromItem, formProblem, headsUp, holidayDate, toInput } from './form'
import type { CalendarItem, WeeklyOffRule } from './types'

const SUNDAY: WeeklyOffRule[] = [{ weekday: 7, weeks: null }]

const item = (over: Partial<CalendarItem> & { key: string }): CalendarItem => ({
  kind: 'holiday',
  title: over.key,
  chip: over.key,
  start: '2027-01-26',
  end: '2027-01-26',
  halfDay: false,
  closesClasses: true,
  note: '',
  detail: '',
  eventId: over.key,
  userId: null,
  ...over,
})

describe('quick-pick dates', () => {
  it('uses the year being looked at, or the next one when this year’s day has gone by', () => {
    expect(holidayDate(1, 26, 2027, '2026-12-23')).toBe('2027-01-26')
    expect(holidayDate(12, 25, 2026, '2026-12-23')).toBe('2026-12-25')
    expect(holidayDate(1, 26, 2026, '2026-12-23')).toBe('2027-01-26')
    expect(holidayDate(1, 26, 2025, '2026-12-23')).toBe('2025-01-26')
  })
})

describe('what the form sends', () => {
  it('sends leave as leave for a person, whatever was typed as a name', () => {
    const form = {
      ...blankForm('2027-01-06', 'leave'),
      title: 'typed',
      userId: 'u1',
      halfDay: true,
      closesClasses: true,
    }
    expect(toInput(form)).toMatchObject({
      kind: 'leave',
      title: 'On leave',
      userId: 'u1',
      halfDay: false,
      closesClasses: false,
    })
  })

  it('sends a half day as running classes', () => {
    const form = { ...blankForm('2027-01-27', 'closed'), title: 'Closes at 1 pm', halfDay: true }
    expect(toInput(form)).toMatchObject({ halfDay: true, closesClasses: false, userId: null, endDate: null })
  })

  it('sends a whole-day holiday as closing classes unless told otherwise', () => {
    const form = { ...blankForm('2027-01-26'), title: 'Republic Day' }
    expect(toInput(form).closesClasses).toBe(true)
    expect(toInput({ ...form, closesClasses: false }).closesClasses).toBe(false)
  })

  it('brings an existing entry back into the form', () => {
    const leave = item({
      key: 'e9',
      kind: 'leave',
      title: 'Priya on leave',
      start: '2027-01-06',
      end: '2027-01-07',
      userId: 'u1',
      note: 'wedding',
      closesClasses: false,
    })
    expect(formFromItem(leave as CalendarItem & { kind: 'leave' })).toMatchObject({
      id: 'e9',
      kind: 'leave',
      title: '',
      endDate: '2027-01-07',
      userId: 'u1',
      note: 'wedding',
    })
  })
})

describe('what stops a save', () => {
  it('asks for what is missing, in the order a person fills it in', () => {
    expect(formProblem({ ...blankForm('2027-01-26'), startDate: '' })).toBe('Choose a start date.')
    expect(formProblem({ ...blankForm('2027-01-26'), endDate: '2027-01-25', title: 'x' })).toBe(
      'The end date is before the start date.',
    )
    expect(formProblem(blankForm('2027-01-26'))).toBe('Give it a name.')
    expect(formProblem(blankForm('2027-01-26', 'leave'))).toBe('Choose who is on leave.')
    expect(formProblem({ ...blankForm('2027-01-26'), title: 'Republic Day' })).toBeNull()
    expect(formProblem({ ...blankForm('2027-01-26', 'leave'), userId: 'u1' })).toBeNull()
  })
})

describe('heads-up', () => {
  it('warns when leave lands on a holiday', () => {
    const form = { ...blankForm('2027-01-25', 'leave'), endDate: '2027-01-27', userId: 'u1' }
    const warnings = headsUp(form, [item({ key: 'rd', title: 'Republic Day' })], SUNDAY, 'Meena')
    expect(warnings).toEqual(['Republic Day is already a holiday on 26 Jan, so leave is not needed that day.'])
  })

  it('names the others who are off in the same days, and the person when they already are', () => {
    const form = { ...blankForm('2027-01-12', 'leave'), userId: 'u1' }
    const items = [
      item({ key: 'a', kind: 'leave', title: 'Priya on leave', start: '2027-01-12', end: '2027-01-12', userId: 'u2' }),
      item({ key: 'b', kind: 'leave', title: 'Arun on leave', start: '2027-01-12', end: '2027-01-12', userId: 'u3' }),
      item({ key: 'c', kind: 'leave', title: 'Meena on leave', start: '2027-01-12', end: '2027-01-12', userId: 'u1' }),
    ]
    expect(headsUp(form, items, SUNDAY, 'Meena')).toEqual([
      'Meena is already on leave on some of these days.',
      'Priya and Arun are also off in these dates.',
    ])
  })

  it('does not count the entry being changed as a clash with itself', () => {
    const form = { ...blankForm('2027-01-26'), id: 'rd', title: 'Republic Day' }
    expect(headsUp(form, [item({ key: 'rd', eventId: 'rd', title: 'Republic Day' })], SUNDAY, '')).toEqual([])
  })

  it('warns about a holiday on a weekly off, a second holiday on a day, and a batch that is starting', () => {
    const sunday = { ...blankForm('2027-01-10'), title: 'Local day' }
    expect(headsUp(sunday, [], SUNDAY, '')).toEqual(['10 Jan is a Sunday, which is already a weekly off.'])

    const twice = { ...blankForm('2027-01-26'), title: 'Another' }
    expect(headsUp(twice, [item({ key: 'rd', title: 'Republic Day' })], SUNDAY, '')).toEqual([
      'Republic Day is already on the calendar for 26 Jan.',
    ])

    const starts = item({
      key: 'b1',
      kind: 'batch',
      title: 'Python starts',
      start: '2027-01-26',
      end: '2027-01-26',
      eventId: null,
      closesClasses: false,
    })
    expect(headsUp(twice, [starts], SUNDAY, '')).toEqual([
      'Python starts on 26 Jan: no class that day, so its first class is the next class day.',
    ])
    expect(headsUp({ ...twice, closesClasses: false }, [starts], SUNDAY, '')).toEqual([])

    const ends = item({
      key: 'batch:end:2027-01-26:Python:',
      kind: 'batch',
      title: 'Python ends',
      start: '2027-01-26',
      end: '2027-01-26',
      eventId: null,
      closesClasses: false,
    })
    expect(headsUp(twice, [ends], SUNDAY, '')).toEqual([
      'Python ends on 26 Jan: unless its end date was set by hand, it moves to the last day before this.',
    ])
  })

  it('stays quiet for an event, and while the dates are unusable', () => {
    expect(headsUp({ ...blankForm('2027-01-26', 'event'), title: 'Party' }, [item({ key: 'x' })], SUNDAY, '')).toEqual(
      [],
    )
    expect(headsUp({ ...blankForm('2027-01-26'), endDate: '2027-01-01' }, [item({ key: 'x' })], SUNDAY, '')).toEqual([])
  })
})

describe('what saving does', () => {
  it('says what follows the calendar: reminders, attendance and batch end dates', () => {
    const text = effectsOf({ ...blankForm('2027-01-26'), title: 'Republic Day' }, '').join(' ')
    expect(text).toContain('Daily-update reminders skip it, and nobody is counted as missing.')
    expect(text).toContain(
      'only an admin can mark attendance that day, and automatic batch end dates move to the last day before it',
    )
    expect(text).not.toContain('do not follow the calendar yet')
    expect(
      effectsOf({ ...blankForm('2027-01-26'), title: 'Staff only', closesClasses: false }, '').join(' '),
    ).toContain('Student classes are marked as running.')
    expect(effectsOf({ ...blankForm('2027-01-27'), halfDay: true, title: 'x' }, '').join(' ')).toContain(
      'Daily-update reminders still go out.',
    )
    expect(effectsOf({ ...blankForm('2027-01-12', 'leave') }, 'Priya').join(' ')).toContain(
      'No daily-update reminder goes to them on these days, and they are not counted as missing.',
    )
    expect(effectsOf({ ...blankForm('2027-01-26', 'event'), title: 'x' }, '')).toEqual([
      'Shown on the calendar only.',
      'Working days and reminders are unchanged.',
    ])
  })

  it('says a half day stays a working day', () => {
    expect(effectsOf({ ...blankForm('2027-01-27'), halfDay: true, title: 'x' }, '')[0]).toBe(
      'Shown as a half day. It stays a working day.',
    )
  })
})
