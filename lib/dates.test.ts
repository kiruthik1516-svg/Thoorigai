import { describe, expect, it } from 'vitest'
import { financialYearFor, formatIndiaDate, formatIndiaDateTime } from './dates'

describe('financial year boundaries', () => {
  it('keeps 31 March in the year ending that day and starts the next year on 1 April', () => {
    expect(financialYearFor('2026-03-31')).toBe('2025-26')
    expect(financialYearFor('2026-04-01')).toBe('2026-27')
  })

  it('rejects invalid dates', () => {
    expect(() => financialYearFor('not-a-date')).toThrow(RangeError)
  })
})

describe('display dates (India calendar on server and browser)', () => {
  it('shows a timestamp on its India date, even when it is the previous day in UTC', () => {
    // 20:00 UTC on 9 Oct is 01:30 IST on 10 Oct.
    expect(formatIndiaDate('2026-10-09T20:00:00Z')).toBe('10 Oct 2026')
  })

  it('keeps a calendar day as that day', () => {
    expect(formatIndiaDate('2026-12-04')).toBe('4 Dec 2026')
    expect(formatIndiaDate('2026-12-04', { weekday: true })).toBe('Fri, 4 Dec, 2026')
  })

  it('shows date and time in India time', () => {
    expect(formatIndiaDateTime('2026-12-04T12:35:00Z')).toBe('4 Dec 2026, 6:05 pm')
  })

  it('falls back for missing or unreadable values', () => {
    expect(formatIndiaDate(null)).toBe('—')
    expect(formatIndiaDate('not a date', { fallback: 'Default' })).toBe('Default')
    expect(formatIndiaDateTime(undefined, 'never')).toBe('never')
  })
})
