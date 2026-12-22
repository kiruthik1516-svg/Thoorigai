import { describe, expect, it } from 'vitest'
import {
  isSplitPayment,
  paymentMethodLabel,
  paymentParts,
  paymentPartLines,
  paymentReferenceLines,
} from './payment-parts'

const single = { method: 'UPI', amount: 6000, transactionId: 'UTR-1' }
const split = {
  method: 'Split',
  amount: 6000,
  parts: [
    { method: 'Cash', amount: 3000 },
    { method: 'UPI', amount: 3000, transactionId: 'UTR-900' },
  ],
}

describe('how a payment was made', () => {
  it('counts a payment read without its parts as made the one way it says', () => {
    expect(paymentParts(single)).toEqual([{ method: 'UPI', amount: 6000, transactionId: 'UTR-1' }])
    expect(paymentParts({ method: 'Online Transfer', amount: 10 })[0].method).toBe('Bank Transfer')
    expect(isSplitPayment(single)).toBe(false)
  })

  it('reads the parts of a split', () => {
    expect(paymentParts(split)).toHaveLength(2)
    expect(isSplitPayment(split)).toBe(true)
    // Two transfers are still a split.
    expect(
      isSplitPayment({
        method: 'Split',
        amount: 5,
        parts: [
          { method: 'UPI', amount: 2 },
          { method: 'UPI', amount: 3 },
        ],
      }),
    ).toBe(true)
  })

  it('labels a list row: the method as stored, or each method once', () => {
    expect(paymentMethodLabel(single)).toBe('UPI')
    expect(paymentMethodLabel({ method: 'Online Transfer', amount: 1 })).toBe('Online Transfer')
    expect(paymentMethodLabel(split)).toBe('Cash + UPI')
    expect(
      paymentMethodLabel({
        method: 'Split',
        amount: 5,
        parts: [
          { method: 'UPI', amount: 2 },
          { method: 'UPI', amount: 3 },
        ],
      }),
    ).toBe('UPI')
    // A split whose parts were not read still says what it is.
    expect(paymentMethodLabel({ method: 'Split', amount: 5 })).toBe('Split')
  })

  it('lists each part with its amount, and its reference', () => {
    expect(paymentPartLines(split, (rupees) => `₹${rupees}`)).toEqual(['Cash ₹3000', 'UPI ₹3000'])
    expect(paymentPartLines(split)).toEqual(['Cash ₹3,000', 'UPI ₹3,000'])
    expect(paymentReferenceLines(split)).toEqual(['UPI: UTR-900'])
    expect(paymentReferenceLines(single)).toEqual(['UTR-1'])
    expect(paymentReferenceLines({ method: 'Cash', amount: 1 })).toEqual([])
  })
})
