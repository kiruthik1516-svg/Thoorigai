import { money } from '@/lib/formatters'
import { amountInWords, rupeesToPaise } from '@/lib/money'
import { brand } from '@/lib/brand'
import { isOpeningBalanceReceipt } from '@/lib/invoice-number'
import type { InvoiceFormState } from '../invoice-document'

function fmtDate(d: string) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return day + '-' + months[parseInt(m) - 1] + '-' + y
}

/** Imported opening balances were never GST invoices: they print as receipts. */
function isPaymentReceipt(documentNumber: string, paymentType?: string) {
  return isOpeningBalanceReceipt({ invoice: documentNumber, paymentType })
}

function effectiveCourse(form: InvoiceFormState) {
  return form.courseName === 'custom' ? form.courseCustom : form.courseName
}

export function InvoiceCopy({
  form,
  taxableValue,
  gstAmount,
  halfGst,
  grandTotal,
  gstRate,
  isInclusive,
  gstin,
  verificationCode,
  qrCode,
  signature,
  copy,
  balanceAfter,
  cancelled = false,
}: {
  form: InvoiceFormState
  taxableValue: number
  gstAmount: number
  halfGst: number
  grandTotal: number
  gstRate: number
  isInclusive: boolean
  gstin: string | null
  verificationCode?: string
  qrCode: string | null
  signature?: string
  copy: string
  balanceAfter?: number
  cancelled?: boolean
}) {
  const course = effectiveCourse(form) || '—'
  // Money paid in more than one way lists each way and its amount; each reference stays with its way.
  const splitParts = form.paymentParts && form.paymentParts.length > 1 ? form.paymentParts : null
  const splitReferences = (splitParts ?? [])
    .filter((part) => part.transactionId)
    .map((part) => `${part.method}: ${part.transactionId}`)
  return (
    <section className="ttk-invoice-copy" style={cancelled ? { position: 'relative' } : undefined}>
      {cancelled && (
        <div
          aria-label="This invoice is cancelled"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        >
          <span
            style={{
              transform: 'rotate(-18deg)',
              border: '4px solid #b91c1c',
              color: '#b91c1c',
              padding: '4px 18px',
              fontSize: 44,
              fontWeight: 800,
              letterSpacing: 6,
              opacity: 0.55,
            }}
          >
            CANCELLED
          </span>
        </div>
      )}
      <div className="ttk-invoice-top">
        <div>
          <h2>
            {isPaymentReceipt(form.invoiceNumber, form.paymentType) ? 'PAYMENT RECEIPT' : 'INVOICE'} -{' '}
            {form.invoiceNumber || '—'}
            {cancelled ? ' (CANCELLED)' : ''}
          </h2>
          <span>Receipt ID - [ {form.receiptId || '—'} ]</span>
        </div>
        {/* Copy label with the verification QR centred below it, out of the flow so it adds no height. */}
        <div className="ttk-copy-col">
          <b>{copy}</b>
          {verificationCode &&
            (qrCode ? (
              <img className="ttk-invoice-qr" src={qrCode} alt="Verification QR code for this invoice" />
            ) : (
              <div className="ttk-invoice-qr" />
            ))}
        </div>
      </div>
      <header className="ttk-invoice-brand">
        <div className="ttk-invoice-logo">
          <img src={brand.logoPath} alt={brand.shortName} />
        </div>
        <div>
          <h2>{brand.legalName}</h2>
          <p>{brand.address}</p>
          <p>
            Phone: {brand.phone} | {brand.tagline}
          </p>
          <strong>GST No: {gstin || 'GSTIN not configured'}</strong>
        </div>
      </header>
      <div className="ttk-invoice-meta">
        <span>
          <b>Customer:</b> {form.studentName || '—'}
        </span>
        <span>
          <b>Mobile:</b> {form.mobile || '—'}
        </span>
        <span>
          <b>ID:</b> {form.studentId || '—'}
        </span>
        <span>
          <b>Date:</b> {fmtDate(form.date)}
        </span>
      </div>
      <p className="ttk-course-line">
        <b>Course:</b> {course}
      </p>
      <div className="ttk-invoice-grid">
        <table>
          <thead>
            <tr>
              <th>S.No</th>
              <th>Particular</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>{form.paymentType || 'Course fee payment'}</td>
              <td>{money(taxableValue)}</td>
            </tr>
            {gstRate > 0 && (
              <>
                <tr className="ttk-gst-row">
                  <td />
                  <td>CGST ({gstRate / 2}%)</td>
                  <td>{money(halfGst)}</td>
                </tr>
                <tr className="ttk-gst-row">
                  <td />
                  <td>SGST ({gstRate / 2}%)</td>
                  <td>{money(gstAmount - halfGst)}</td>
                </tr>
              </>
            )}
            <tr className="ttk-total-row">
              <td />
              <td>Grand Total</td>
              <td>{money(grandTotal)}</td>
            </tr>
          </tbody>
        </table>
        <div className="ttk-payment-aside">
          <span>Payment Mode</span>
          {splitParts ? (
            splitParts.map((part, index) => (
              <strong key={`${part.method}-${index}`} className="ttk-payment-part">
                {part.method} {money(part.amount)}
              </strong>
            ))
          ) : (
            <strong>{form.paymentMode || '—'}</strong>
          )}
          <span>Transaction ID</span>
          {splitReferences.length > 0 ? (
            splitReferences.map((line) => (
              <strong key={line} className="ttk-payment-part">
                {line}
              </strong>
            ))
          ) : (
            <strong>{form.transactionId || form.receiptId || '—'}</strong>
          )}
        </div>
      </div>
      <p className="ttk-amount-words">{grandTotal > 0 ? amountInWords(rupeesToPaise(grandTotal)) : '—'}</p>
      {balanceAfter !== undefined && (
        <p className="ttk-balance-due">
          Balance to be paid: <b>{balanceAfter > 0 ? money(balanceAfter) : 'Nil (course fees fully paid)'}</b>
        </p>
      )}
      <div className="ttk-invoice-footer">
        <div className="ttk-invoice-terms">
          <b>Terms &amp; Conditions</b>
          <ol>
            {gstRate > 0 ? (
              isInclusive ? (
                <li>Course fee is inclusive of GST ({gstRate}%).</li>
              ) : (
                <li>GST ({gstRate}%) is charged on top of the base course fee.</li>
              )
            ) : (
              <li>
                No GST applicable on this{' '}
                {isPaymentReceipt(form.invoiceNumber, form.paymentType) ? 'receipt' : 'invoice'}.
              </li>
            )}
            <li>Students must pay the full fees before completing the course.</li>
            <li>Agreed instalment dates help students complete the course on schedule.</li>
            <li>Registration fees are non-refundable once paid.</li>
            <li>Refunds are not allowed under normal circumstances.</li>
          </ol>
        </div>
        <div className="ttk-authorized">
          {signature && <img className="ttk-signature" src={signature} alt="Authorized signature" />}
          Authorized Signature
        </div>
      </div>
    </section>
  )
}
