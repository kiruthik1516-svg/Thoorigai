import { calculateGstExclusive, calculateGstInclusive, paiseToRupees, rupeesToPaise } from '@/lib/money'
import type { Payment } from '@/lib/types'

/** What a printed invoice says, and the sums on it. Shared by the invoice editor and the public verification page. */

export const PAYMENT_TYPES = [
  '1st Part Fees Payment',
  '2nd Part Fees Payment',
  '3rd Part Fees Payment',
  '4th Part Fees Payment',
  'Full Course Fees Payment',
  'Registration Fees',
]

export type InvoiceFormState = {
  invoiceNumber: string
  receiptId: string
  date: string
  studentName: string
  mobile: string
  studentId: string
  courseName: string
  courseCustom: string
  paymentType: string
  grossAmount: string
  paymentMode: string
  transactionId: string
}

/** `grossAmount` is the amount as shown on the invoice, which the editor can change for one printout. */
export function invoiceAmounts(payment: Payment, grossAmount: string, currentGstRate: number) {
  // F-07: a recorded payment carries its own tax treatment and amounts. Use them while the amount
  // is unchanged, so later course or GST-setting edits never alter an issued invoice.
  const usesStoredTax =
    payment.gstInclusive !== undefined &&
    payment.taxableValue !== undefined &&
    payment.grandTotal !== undefined &&
    grossAmount === String(payment.amount)
  // An edited amount is what the student paid, so GST is taken out of it (as the server does).
  const isInclusive = usesStoredTax ? Boolean(payment.gstInclusive) : true

  const gross = parseFloat(grossAmount) || 0
  const grossPaise = rupeesToPaise(gross)
  const breakdown = isInclusive
    ? calculateGstInclusive(grossPaise, currentGstRate)
    : calculateGstExclusive(grossPaise, currentGstRate)
  return {
    isInclusive,
    gross,
    taxableValue: usesStoredTax ? Number(payment.taxableValue) : paiseToRupees(breakdown.taxablePaise),
    gstAmount: usesStoredTax
      ? paiseToRupees(rupeesToPaise(payment.cgst ?? 0) + rupeesToPaise(payment.sgst ?? 0))
      : paiseToRupees(breakdown.gstPaise),
    halfGst: usesStoredTax ? Number(payment.cgst ?? 0) : paiseToRupees(breakdown.cgstPaise),
    grandTotal: usesStoredTax ? Number(payment.grandTotal) : paiseToRupees(breakdown.totalPaise),
    gstRate: usesStoredTax ? (payment.gstRate ?? 0) : currentGstRate,
  }
}
