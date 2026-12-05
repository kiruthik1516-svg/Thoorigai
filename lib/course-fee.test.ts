import { describe, expect, it } from 'vitest'
import { allInCourseFee } from './course-fee'

describe('allInCourseFee', () => {
  it('keeps a fee that already includes GST', () => {
    expect(allInCourseFee({ fee: 25000, gstInclusive: true }, 18)).toBe(25000)
  })

  it('adds GST to a fee priced before GST', () => {
    expect(allInCourseFee({ fee: 42000, gstInclusive: false }, 18)).toBe(49560)
    expect(allInCourseFee({ fee: 42000, gstInclusive: false }, 0)).toBe(42000)
  })

  it('treats a missing or zero fee as unknown', () => {
    expect(allInCourseFee({ fee: 0, gstInclusive: false }, 18)).toBe(0)
  })
})
