import { calculateGstExclusive, calculateGstInclusive, paiseToRupees, rupeesToPaise } from '@/lib/money'
import type { Payment, PaymentPart } from '@/lib/types'
import { normalizePaymentMethod } from '@/lib/payment-methods'
import { paymentParts } from '@/lib/payment-parts'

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
  /** The ways it was paid, when more than one: the copy lists each. Empty or missing for an ordinary payment. */
  paymentParts?: PaymentPart[]
}

/**
 * How a recorded payment prints: the method and reference as stored, or, for money paid in more than one
 * way, each way with its amount (the references of a split stay with their part).
 */
export function invoicePaymentFields(
  payment: Payment,
): Pick<InvoiceFormState, 'paymentMode' | 'transactionId' | 'paymentParts'> {
  const parts = paymentParts(payment)
  if (parts.length > 1) return { paymentMode: 'Split', transactionId: '', paymentParts: parts }
  return { paymentMode: normalizePaymentMethod(payment.method), transactionId: payment.transactionId ?? '' }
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
