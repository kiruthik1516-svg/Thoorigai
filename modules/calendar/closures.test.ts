import { describe, expect, it } from 'vitest'
import { closureDates, closureOn, closureWindow, NO_CLASS_CLOSURES } from './closures'

const closures = [
  { date: '2027-01-14', title: 'Pongal' },
  { date: '2027-01-15', title: 'Pongal' },
]

describe('class closures', () => {
  it('finds the closure on a date, or none', () => {
    expect(closureOn(closures, '2027-01-15')).toEqual({ date: '2027-01-15', title: 'Pongal' })
    expect(closureOn(closures, '2027-01-16')).toBeNull()
    expect(closureOn(NO_CLASS_CLOSURES, '2027-01-15')).toBeNull()
  })

  it('lists just the dates', () => {
    expect(closureDates(closures)).toEqual(['2027-01-14', '2027-01-15'])
    expect(closureDates(NO_CLASS_CLOSURES)).toEqual([])
  })

  it('asks about a window the database accepts (under 2000 days) and that covers a long log sheet', () => {
    const { from, to } = closureWindow('2026-12-23')
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
    expect(days).toBeLessThan(2000)
    expect(from < '2024-01-01').toBe(true)
    expect(to > '2028-12-31').toBe(true)
  })
})
