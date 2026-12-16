import { invoiceAmounts, PAYMENT_TYPES, type InvoiceFormState } from '@/modules/payments/invoice-document'
import { normalizePaymentMethod } from '@/lib/payment-methods'
import { paiseToRupees } from '@/lib/money'
import { paymentFromRow } from '@/lib/server-data'

/** What `public_verify_invoice` returns. Amounts are in paise. */
export type InvoiceRow = {
  payment: Record<string, unknown>
  student: { register_id: number; name: string; phone: string | null; course: string | null }
  balance_after: number
  gstin: string | null
  current_gst_rate: number
}

/** The printed invoice's contents, filled in the way the signed-in invoice screen fills them. */
export function invoiceSheetFromRow(code: string, row: InvoiceRow) {
  const payment = paymentFromRow({
    ...row.payment,
    student_name: row.student.name,
    student_register_id: row.student.register_id,
    verification_code: code,
  })
  const form: InvoiceFormState = {
    invoiceNumber: payment.invoice,
    receiptId: payment.id,
    date: payment.paymentDate ?? '',
    studentName: row.student.name,
    mobile: row.student.phone ?? '',
    studentId: `TAI-${row.student.register_id}`,
    courseName: row.student.course ?? '',
    courseCustom: '',
    paymentType: payment.paymentType || PAYMENT_TYPES[0]!,
    grossAmount: String(payment.amount),
    paymentMode: normalizePaymentMethod(payment.method),
    transactionId: payment.transactionId ?? '',
  }
  const amounts = invoiceAmounts(payment, form.grossAmount, Number(row.current_gst_rate))
  return { form, ...amounts, gstin: row.gstin, balanceAfter: paiseToRupees(Number(row.balance_after)) }
}
