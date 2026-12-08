import { describe, expect, it } from 'vitest'
import { invoicePdfName } from '@/lib/invoice-number'

describe('invoicePdfName', () => {
  it('joins the student name and the invoice number', () => {
    expect(invoicePdfName('JOHN SAMUEL.J', 'INV00000011')).toBe('JOHN SAMUEL.J - INV00000011')
  })

  it('drops characters a file name cannot hold and tidies spaces', () => {
    expect(invoicePdfName('  A/B:  C*?  ', 'INV"1"<2>|3')).toBe('A B C - INV 1 2 3')
  })

  it('leaves out a missing part instead of printing a dangling dash', () => {
    expect(invoicePdfName('', 'INV00000011')).toBe('INV00000011')
    expect(invoicePdfName('Asha', '')).toBe('Asha')
    expect(invoicePdfName('', '')).toBe('')
  })
})
