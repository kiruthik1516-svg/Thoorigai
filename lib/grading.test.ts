import { describe, expect, it } from 'vitest'
import { GRADE_BANDS, PASS_PERCENT, displayPercent, gradeFor, isPassingScore } from './grading'

describe('grading', () => {
  it('passes at exactly 40% of the max score', () => {
    expect(PASS_PERCENT).toBe(40)
    expect(isPassingScore(20, 50)).toBe(true)
    expect(isPassingScore(19.9, 50)).toBe(false)
  })

  it('grades by the shared bands', () => {
    expect(gradeFor(39, 100)).toBe('Remedial')
    expect(gradeFor(40, 100)).toBe('Pass')
    expect(gradeFor(69.9, 100)).toBe('Pass')
    expect(gradeFor(70, 100)).toBe('First Class')
    expect(gradeFor(84.9, 100)).toBe('First Class')
    expect(gradeFor(85, 100)).toBe('Distinction')
    expect(gradeFor(30, 30)).toBe('Distinction')
    expect(GRADE_BANDS.map((b) => b.grade)).toEqual(['Remedial', 'Pass', 'First Class', 'Distinction'])
  })

  it('never shows a percentage on the far side of a boundary the score has not reached', () => {
    expect(displayPercent(39.6, 100)).toBe(39) // fails, so must not read "40%"
    expect(displayPercent(84.6, 100)).toBe(84) // First Class, so must not read "85%"
    expect(displayPercent(29, 100)).toBe(29) // 0.29 * 100 is 28.999…; still 29
    expect(displayPercent(12, 30)).toBe(40)
    expect(displayPercent(5, 0)).toBe(0)
  })
})
