import { describe, expect, it } from 'vitest'
import { amountInWords, knownPhone, money } from './formatters'

describe('legacy rupee formatters', () => {
  it('converts rupee values to shared INR and amount-in-words formatting', () => {
    expect(money(1200)).toContain('1,200')
    expect(amountInWords(1.5)).toContain('One and Fifty Paise')
  })
})

describe('knownPhone', () => {
  it('treats blanks and all-zero placeholders as missing', () => {
    expect(knownPhone('9876543210')).toBe('9876543210')
    expect(knownPhone(' +91 98765 43210 ')).toBe('+91 98765 43210')
    expect(knownPhone('0000000000')).toBeNull()
    expect(knownPhone('000-000-0000')).toBeNull()
    expect(knownPhone('')).toBeNull()
    expect(knownPhone(null)).toBeNull()
  })
})
