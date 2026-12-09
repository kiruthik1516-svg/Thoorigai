import { describe, expect, it } from 'vitest'
import { evenColumns } from './even-grid'

describe('evenColumns', () => {
  it('fills a single row when everything fits', () => {
    expect([1, 2, 3, 4].map((n) => evenColumns(n, 4))).toEqual([1, 2, 3, 4])
  })
  it('balances rows instead of leaving one card alone', () => {
    expect(evenColumns(4, 3)).toBe(2)
    expect(evenColumns(4, 2)).toBe(2)
    expect(evenColumns(6, 3)).toBe(3)
    expect(evenColumns(8, 4)).toBe(4)
  })
  it('never exceeds the maximum', () => {
    expect(evenColumns(7, 3)).toBe(3)
    expect(evenColumns(10, 4)).toBe(4)
  })
  it('handles empty and single', () => {
    expect(evenColumns(0, 3)).toBe(1)
    expect(evenColumns(1, 3)).toBe(1)
  })
})
