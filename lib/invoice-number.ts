/** Payment type of the balances imported from the old spreadsheet. They were never GST invoices. */
export const OPENING_BALANCE_PAYMENT_TYPE = 'Opening balance (imported)'

/**
 * Imported opening balances print as receipts, not tax invoices. The payment type says so; the old
 * `OPENING-<register id>` number is still recognised for rows that have not been renumbered yet.
 */
export function isOpeningBalanceReceipt(payment: { invoice?: string | null; paymentType?: string | null }): boolean {
  return payment.paymentType === OPENING_BALANCE_PAYMENT_TYPE || (payment.invoice ?? '').startsWith('OPENING-')
}

/** "Student Name - INV00000011", without characters a file name cannot hold. */
export function invoicePdfName(studentName: string, invoiceNumber: string) {
  const clean = (value: string) =>
    value
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  return [clean(studentName), clean(invoiceNumber)].filter(Boolean).join(' - ')
}
