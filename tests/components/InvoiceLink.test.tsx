// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { InvoiceLink, invoiceHref } from '@/components/shared/InvoiceLink'
import { PaymentsTable } from '@/components/shared/PaymentsTable'
import type { Payment } from '@/lib/types'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

afterEach(() => {
  cleanup()
  push.mockClear()
})

describe('invoice links', () => {
  it('points every invoice at the same address, encoded', () => {
    expect(invoiceHref('TTK-INV-0001')).toBe('/invoices/TTK-INV-0001')
    expect(invoiceHref('a/b c')).toBe('/invoices/a%2Fb%20c')
  })

  it('is a real link, so open-in-new-tab and the keyboard work', () => {
    render(<InvoiceLink invoice="TTK-INV-0001" />)
    const link = screen.getByRole('link', { name: 'TTK-INV-0001' })
    expect(link).toHaveAttribute('href', '/invoices/TTK-INV-0001')
    expect(link).toHaveAttribute('title', 'Open invoice TTK-INV-0001')
  })

  it('does not also trigger a clickable row around it', () => {
    const onRow = vi.fn()
    render(
      <div onClick={onRow}>
        <InvoiceLink invoice="TTK-INV-0001" />
      </div>,
    )
    fireEvent.click(screen.getByRole('link'))
    expect(onRow).not.toHaveBeenCalled()
  })

  it('is what the payment history table uses for each invoice number', () => {
    const payment = {
      id: 'p1',
      student: 'A Student',
      method: 'UPI',
      date: '07-Dec-2026',
      amount: 1000,
      invoice: 'TTK-INV-0042',
      studentId: 1001,
    } as Payment
    render(<PaymentsTable payments={[payment]} />)
    expect(screen.getByRole('link', { name: 'TTK-INV-0042' })).toHaveAttribute('href', '/invoices/TTK-INV-0042')
  })

  it('opens the invoice when anywhere on its row is clicked, and only once when the number is clicked', () => {
    const payment = {
      id: 'p1',
      student: 'A Student',
      method: 'UPI',
      date: '07-Dec-2026',
      amount: 1000,
      invoice: 'INV00000042',
      studentId: 1001,
    } as Payment
    render(<PaymentsTable payments={[payment]} />)
    fireEvent.click(screen.getByText('A Student'))
    expect(push).toHaveBeenCalledWith('/invoices/INV00000042')
    push.mockClear()
    fireEvent.click(screen.getByRole('link', { name: 'INV00000042' }))
    expect(push).not.toHaveBeenCalled()
  })
})
