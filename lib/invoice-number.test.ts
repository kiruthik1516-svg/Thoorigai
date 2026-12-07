import { describe, expect, it } from 'vitest'
import { isOpeningBalanceReceipt, OPENING_BALANCE_PAYMENT_TYPE } from '@/lib/invoice-number'

describe('isOpeningBalanceReceipt', () => {
  it('knows an imported opening balance by its payment type, whatever its number', () => {
    expect(isOpeningBalanceReceipt({ invoice: 'INV00000011', paymentType: OPENING_BALANCE_PAYMENT_TYPE })).toBe(true)
  })

  it('still recognises the old OPENING- number', () => {
    expect(isOpeningBalanceReceipt({ invoice: 'OPENING-1017' })).toBe(true)
  })

  it('treats every other payment as a tax invoice', () => {
    expect(isOpeningBalanceReceipt({ invoice: 'INV11121424', paymentType: 'Part Fees Payment' })).toBe(false)
    expect(isOpeningBalanceReceipt({ invoice: 'INV00000012' })).toBe(false)
    expect(isOpeningBalanceReceipt({})).toBe(false)
  })
})
