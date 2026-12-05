import { describe, expect, it } from 'vitest'
import { ALL_PAYMENT_METHODS, isKnownPaymentMethod, normalizePaymentMethod } from './payment-methods'

describe('payment methods', () => {
  it('keeps every canonical method as it is', () => {
    for (const method of ALL_PAYMENT_METHODS) expect(normalizePaymentMethod(method)).toBe(method)
  })

  it('folds common spellings into one method', () => {
    expect(normalizePaymentMethod('Online Transfer')).toBe('Bank Transfer')
    expect(normalizePaymentMethod(' neft ')).toBe('Bank Transfer')
    expect(normalizePaymentMethod('GPay')).toBe('UPI')
    expect(normalizePaymentMethod('Demand  Draft')).toBe('Cheque')
    expect(normalizePaymentMethod('debit card')).toBe('Card')
    expect(normalizePaymentMethod('Initial Payment')).toBe('Other')
  })

  it('treats anything unknown or empty as Other', () => {
    expect(normalizePaymentMethod('barter')).toBe('Other')
    expect(normalizePaymentMethod('')).toBe('Other')
    expect(normalizePaymentMethod(null)).toBe('Other')
    expect(isKnownPaymentMethod('barter')).toBe(false)
    expect(isKnownPaymentMethod('upi')).toBe(true)
  })
})
