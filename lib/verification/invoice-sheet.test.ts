import { expect, it, vi } from 'vitest'
import { invoiceSheetFromRow, type InvoiceRow } from './invoice-sheet'

vi.mock('server-only', () => ({}))

const row: InvoiceRow = {
  payment: {
    id: 'RCPT-7',
    invoice: 'INV00000007',
    amount: 500000,
    payment_date: '2026-09-29',
    method: 'UPI',
    transaction_id: 'UPI-REF-1',
    payment_type: '2nd Part Fees Payment',
    gst_inclusive: true,
    gst_rate: 18,
    taxable_value: 423729,
    cgst: 38136,
    sgst: 38135,
    grand_total: 500000,
  },
  student: { register_id: 1044, name: 'Sample Student', phone: '9000000002', course: 'Professional Course' },
  balance_after: 300000,
  gstin: 'SAMPLE-GSTIN',
  current_gst_rate: 5,
}

it('fills the invoice from the stored payment, in rupees', () => {
  const sheet = invoiceSheetFromRow('code', row)

  expect(sheet.form).toMatchObject({
    invoiceNumber: 'INV00000007',
    receiptId: 'RCPT-7',
    date: '2026-09-29',
    mobile: '9000000002',
    studentId: 'TAI-1044',
    paymentType: '2nd Part Fees Payment',
    paymentMode: 'UPI',
    transactionId: 'UPI-REF-1',
  })
  // The payment's own tax is used, not today's GST setting.
  expect(sheet).toMatchObject({ gstRate: 18, taxableValue: 4237.29, grandTotal: 5000, balanceAfter: 3000 })
})

it('prints each way a split payment was made, from the public verify result', () => {
  const sheet = invoiceSheetFromRow('code', {
    ...row,
    payment: {
      ...row.payment,
      method: 'Split',
      transaction_id: null,
      // The public page returns each part's method and amount, never its reference.
      payment_parts: [
        { position: 1, method: 'Cash', amount: 300000 },
        { position: 2, method: 'UPI', amount: 200000 },
      ],
    },
  })

  expect(sheet.form).toMatchObject({
    paymentMode: 'Split',
    transactionId: '',
    paymentParts: [
      { method: 'Cash', amount: 3000 },
      { method: 'UPI', amount: 2000 },
    ],
  })
})
