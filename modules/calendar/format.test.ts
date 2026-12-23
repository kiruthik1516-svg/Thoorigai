import { describe, expect, it } from 'vitest'
import { weekLabel } from './format'

describe('the week heading', () => {
  it('names the days and the month once when the week stays inside a month', () => {
    expect(weekLabel('2027-01-13')).toBe('11–17 Jan 2027')
    expect(weekLabel('2027-01-17')).toBe('11–17 Jan 2027') // a Sunday is the end of its week
  })

  it('repeats the month when the week crosses one, and the year when it crosses New Year', () => {
    expect(weekLabel('2027-01-30')).toBe('25–31 Jan 2027')
    expect(weekLabel('2027-03-03')).toBe('1–7 Mar 2027')
    expect(weekLabel('2027-02-26')).toBe('22–28 Feb 2027')
    expect(weekLabel('2026-12-30')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(weekLabel('2027-04-29')).toBe('26 Apr – 2 May 2027')
  })
})
