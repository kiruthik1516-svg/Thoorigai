// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { InvoiceCopy } from '@/modules/payments/components/InvoiceCopy'
import type { InvoiceFormState } from '@/modules/payments/invoice-document'

vi.mock('@/lib/brand', () => ({
  brand: {
    legalName: 'Test Academy LLP',
    shortName: 'Test',
    tagline: 'Learn',
    address: '1 Test Street',
    phone: '9000000000',
    logoPath: '/logo.png',
  },
}))

afterEach(cleanup)

const form: InvoiceFormState = {
  invoiceNumber: 'INV00000042',
  receiptId: 'RCPT-42',
  date: '2026-12-22',
  studentName: 'Bala',
  mobile: '9876543210',
  studentId: 'TAI-1001',
  courseName: 'Web',
  courseCustom: '',
  paymentType: '1st Part Fees Payment',
  grossAmount: '6000',
  paymentMode: 'UPI',
  transactionId: 'UTR-1',
}

function renderCopy(overrides: Partial<InvoiceFormState> = {}) {
  return render(
    <InvoiceCopy
      form={{ ...form, ...overrides }}
      taxableValue={5084.75}
      gstAmount={915.25}
      halfGst={457.62}
      grandTotal={6000}
      gstRate={18}
      isInclusive
      gstin={null}
      qrCode={null}
      copy="Original"
    />,
  )
}

describe('InvoiceCopy: how it was paid', () => {
  it('prints one method and its reference for an ordinary payment', () => {
    renderCopy()
    expect(screen.getByText('UPI')).toBeInTheDocument()
    expect(screen.getByText('UTR-1')).toBeInTheDocument()
  })

  it('prints each way a split payment was made, with its amount and its own reference', () => {
    renderCopy({
      paymentMode: 'Split',
      transactionId: '',
      paymentParts: [
        { method: 'Cash', amount: 3000 },
        { method: 'UPI', amount: 3000, transactionId: 'UTR-900' },
      ],
    })
    expect(screen.getByText('Cash ₹3,000')).toBeInTheDocument()
    expect(screen.getByText('UPI ₹3,000')).toBeInTheDocument()
    expect(screen.getByText('UPI: UTR-900')).toBeInTheDocument()
    // The word "Split" is a storage detail, not something to print.
    expect(screen.queryByText('Split')).not.toBeInTheDocument()
  })

  it('falls back to the receipt number when a split has no references (the public copy)', () => {
    renderCopy({
      paymentMode: 'Split',
      transactionId: '',
      paymentParts: [
        { method: 'Cash', amount: 3000 },
        { method: 'UPI', amount: 3000 },
      ],
    })
    expect(screen.getByText('RCPT-42')).toBeInTheDocument()
  })
})
