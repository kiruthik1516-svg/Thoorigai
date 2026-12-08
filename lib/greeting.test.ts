import { describe, expect, it } from 'vitest'
import { firstNameOf, getTimeBasedGreeting, greetWithName } from './greeting'

// Times are written with their India offset: the greeting follows India time whatever the machine's clock says.
const ist = (time: string) => new Date(`2026-09-29T${time}+05:30`)

describe('getTimeBasedGreeting', () => {
  it('returns Good morning between 5:00 and 11:59', () => {
    const result = getTimeBasedGreeting(ist('08:30:00'))
    expect(result.greeting).toBe('Good morning')
    expect(result.subcopy).toContain('Ready for a productive day')
    expect(result.formattedDate).toBe('Tue, 29 Sept 2026')
  })

  it('returns Good afternoon between 12:00 and 16:59', () => {
    const result = getTimeBasedGreeting(ist('14:15:00'))
    expect(result.greeting).toBe('Good afternoon')
    expect(result.subcopy).toContain('Keep up the momentum')
  })

  it('returns Good evening between 17:00 and 21:59', () => {
    const result = getTimeBasedGreeting(ist('19:00:00'))
    expect(result.greeting).toBe('Good evening')
    expect(result.subcopy).toContain("Wrapping up today's sessions")
  })

  it('returns after-hours Good evening between 22:00 and 4:59', () => {
    const resultLate = getTimeBasedGreeting(ist('23:30:00'))
    expect(resultLate.greeting).toBe('Good evening')
    expect(resultLate.subcopy).toContain('Reviewing after-hours academy operations')

    const resultEarly = getTimeBasedGreeting(ist('03:00:00'))
    expect(resultEarly.greeting).toBe('Good evening')
    expect(resultEarly.subcopy).toContain('Reviewing after-hours academy operations')
    expect(getTimeBasedGreeting(ist('00:10:00')).greeting).toBe('Good evening')
  })

  it('follows India time, not the server clock (13:46 UTC is 19:16 in India)', () => {
    const result = getTimeBasedGreeting(new Date('2026-12-04T13:46:00Z'))
    expect(result.greeting).toBe('Good evening')
    expect(result.formattedDate).toBe('Fri, 4 Dec 2026')
  })

  it('uses the India date just after midnight there (18:40 UTC is 00:10 the next day)', () => {
    expect(getTimeBasedGreeting(new Date('2026-12-04T18:40:00Z')).formattedDate).toBe('Sat, 5 Dec 2026')
  })

  it('defaults to current time when no date is provided', () => {
    const result = getTimeBasedGreeting()
    expect(['Good morning', 'Good afternoon', 'Good evening']).toContain(result.greeting)
    expect(result.formattedDate).toBeTruthy()
  })
})

describe('greeting a person by name', () => {
  it('takes the first word of the full name', () => {
    expect(firstNameOf('Kiruthik Kumar')).toBe('Kiruthik')
    expect(firstNameOf('  Priya  ')).toBe('Priya')
  })

  it('has no first name when the name is missing or blank', () => {
    expect(firstNameOf('')).toBeNull()
    expect(firstNameOf('   ')).toBeNull()
    expect(firstNameOf(null)).toBeNull()
    expect(firstNameOf(undefined)).toBeNull()
  })

  it('adds the name after the greeting, or leaves the greeting alone', () => {
    expect(greetWithName('Good morning', 'Kiruthik')).toBe('Good morning, Kiruthik')
    expect(greetWithName('Good morning', null)).toBe('Good morning')
  })
})
