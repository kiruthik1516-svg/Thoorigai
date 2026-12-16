// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { CertificatePrint } from '@/modules/certificates/components/CertificatePrint'
import { InvoicePrint } from '@/modules/payments/components/InvoicePrint'
import { signatureFor, type Signatory } from '@/lib/signatories'
import type { Payment, Student } from '@/lib/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
// The real module reads the site's settings from the environment.
vi.mock('@/lib/brand', () => ({
  brand: { legalName: 'Test Academy', verifyBaseUrl: 'https://verify.example.test', logoPath: '/logo.png' },
}))

const SIGNATORIES: Signatory[] = [
  { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
  { name: 'Kokila M', document: 'invoice', image: 'data:image/png;base64,kokila' },
  { name: 'Christy Jenisha', document: 'certificate', image: 'data:image/png;base64,christy' },
  { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin' },
]

const student = {
  registerId: 7,
  name: 'Asha Kumar',
  course: 'Internship',
  batch: '2026-12-01',
  total: 2400,
  paid: 800,
  phone: '9876543210',
  status: 'Pending',
} as Student

const payment = { id: 'RCPT-1', invoice: 'INV00000001', studentId: 7, student: 'Asha Kumar', amount: 800 } as Payment

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ data: SIGNATORIES }))),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('signatures', () => {
  it('finds a signature by the printed name, ignoring case and spacing', () => {
    expect(signatureFor(SIGNATORIES, '  christy  JENISHA ')).toBe('data:image/png;base64,christy')
    expect(signatureFor(SIGNATORIES, 'Somebody Else')).toBeUndefined()
    expect(signatureFor(SIGNATORIES, '')).toBeUndefined()
  })

  it('signs an invoice as the first invoice signatory, and lets another or none be picked', async () => {
    const user = userEvent.setup()
    render(<InvoicePrint payment={payment} student={student} onBack={vi.fn()} gstin={null} />)
    const picker = await screen.findByLabelText('Signed by')
    const signed = () => screen.getAllByAltText('Authorized signature').map((img) => img.getAttribute('src'))
    expect(signed()).toContain('data:image/png;base64,selva')
    // Certificate signatories are not offered for invoices.
    expect(screen.queryByRole('option', { name: 'Christy Jenisha' })).not.toBeInTheDocument()

    await user.selectOptions(picker, 'Kokila M')
    expect(signed()).toContain('data:image/png;base64,kokila')
    await user.selectOptions(picker, 'No signature')
    expect(screen.queryByAltText('Authorized signature')).not.toBeInTheDocument()
  })

  it('does not sign a cancelled invoice', async () => {
    const cancelled = { ...payment, cancelledAt: '2026-12-10' }
    render(<InvoicePrint payment={cancelled} student={student} onBack={vi.fn()} gstin={null} />)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.queryByAltText('Authorized signature')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Signed by')).not.toBeInTheDocument()
  })

  it('signs a certificate for whoever is picked as director and trainer', async () => {
    const user = userEvent.setup()
    render(<CertificatePrint student={student} onBack={vi.fn()} />)
    await screen.findAllByRole('option', { name: 'Pravin Kumar' })
    // Nobody is filled in until picked, and invoice signatories are not offered.
    expect(screen.queryByRole('option', { name: 'Selva Prakash' })).not.toBeInTheDocument()
    expect(screen.queryByAltText(/^Signature of/)).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Director'), 'Pravin Kumar')
    await user.selectOptions(screen.getByLabelText('Trainer'), 'Christy Jenisha')
    expect(screen.getAllByAltText('Signature of Pravin Kumar')[0]).toHaveAttribute(
      'src',
      'data:image/png;base64,pravin',
    )
    expect(screen.getAllByAltText('Signature of Christy Jenisha')[0]).toBeInTheDocument()
  })
})
