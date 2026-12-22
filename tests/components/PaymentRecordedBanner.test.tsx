// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

const mocks = vi.hoisted(() => ({ search: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.search) }))
import { PaymentRecordedBanner, useRecordedPaymentNotice } from '@/modules/students/components/PaymentRecordedBanner'
import type { Payment } from '@/lib/types'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

const payment = (overrides: Partial<Payment> = {}) =>
  ({
    id: 'RCPT-128',
    student: 'Asha',
    method: 'UPI',
    date: '22 Dec 2026',
    amount: 1000,
    invoice: 'INV00000056',
    studentId: 1047,
    ...overrides,
  }) as Payment

function renderBanner(props: Partial<React.ComponentProps<typeof PaymentRecordedBanner>> = {}) {
  const onDismiss = vi.fn()
  render(
    <PaymentRecordedBanner
      invoice="INV00000056"
      payment={payment()}
      registerId={1047}
      balance={3000}
      canRecordAnother
      onDismiss={onDismiss}
      {...props}
    />,
  )
  return { onDismiss }
}

describe('PaymentRecordedBanner', () => {
  it('says how much came in, which invoice, how it was paid and what is left', () => {
    renderBanner()
    const banner = screen.getByRole('region', { name: 'Payment recorded' })
    expect(banner).toHaveTextContent('₹1,000 received · Invoice INV00000056')
    expect(banner).toHaveTextContent('Paid by UPI')
    expect(banner).toHaveTextContent('₹3,000 left to pay.')
  })

  it('lists each way of a split payment with its amount', () => {
    renderBanner({
      payment: payment({
        method: 'Split',
        parts: [
          { method: 'Cash', amount: 500 },
          { method: 'UPI', amount: 500 },
        ],
      }),
    })
    expect(screen.getByText('Paid by Cash ₹500 + UPI ₹500')).toBeInTheDocument()
  })

  it('opens the invoice or records another payment for the same student', () => {
    renderBanner()
    expect(screen.getByRole('link', { name: /Open invoice/ })).toHaveAttribute('href', '/invoices/INV00000056')
    expect(screen.getByRole('link', { name: /Record another payment/ })).toHaveAttribute(
      'href',
      '/invoices/record?studentId=1047',
    )
  })

  it('offers no further payment when nothing is left, or when the role cannot record one', () => {
    const { onDismiss } = renderBanner({ balance: 0 })
    expect(screen.getByText('Fully paid. Nothing left to pay.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Record another payment/ })).not.toBeInTheDocument()
    cleanup()

    renderBanner({ canRecordAnother: false })
    expect(screen.queryByRole('link', { name: /Record another payment/ })).not.toBeInTheDocument()
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('still names the invoice when the payment is not among the loaded ones', () => {
    renderBanner({ payment: undefined })
    expect(screen.getByText('Tax invoice INV00000056 has been issued.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open invoice/ })).toHaveAttribute('href', '/invoices/INV00000056')
    expect(screen.queryByText(/Paid by/)).not.toBeInTheDocument()
  })

  it('says only that the instalment was credited when there is no invoice number either', () => {
    renderBanner({ payment: undefined, invoice: null })
    expect(screen.getByText('The instalment has been credited to this account.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Open invoice/ })).not.toBeInTheDocument()
  })

  it('can be dismissed', async () => {
    const { onDismiss } = renderBanner()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss banner' }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})

describe('useRecordedPaymentNotice', () => {
  function Probe() {
    const notice = useRecordedPaymentNotice()
    return <p data-testid="notice">{notice ? `invoice:${notice.invoice ?? 'none'}` : 'no notice'}</p>
  }

  it('reads the flags once and takes them out of the address, keeping other parts', () => {
    window.history.replaceState(null, '', '/students/1047?paymentSuccess=true&invoice=INV00000056&tab=fees#top')
    mocks.search = window.location.search
    render(<Probe />)

    expect(screen.getByTestId('notice')).toHaveTextContent('invoice:INV00000056')
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/students/1047?tab=fees#top')
  })

  it('reports no notice, and leaves the address alone, without the flag', () => {
    window.history.replaceState(null, '', '/students/1047?tab=fees')
    mocks.search = window.location.search
    render(<Probe />)

    expect(screen.getByTestId('notice')).toHaveTextContent('no notice')
    expect(window.location.search).toBe('?tab=fees')
  })

  it('ignores a payment flag that is not exactly true', () => {
    window.history.replaceState(null, '', '/students/1047?paymentSuccess=yes&invoice=INV1')
    mocks.search = window.location.search
    render(<Probe />)
    expect(screen.getByTestId('notice')).toHaveTextContent('no notice')
  })
})
