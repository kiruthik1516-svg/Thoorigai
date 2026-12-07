// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { InvoiceLink, invoiceHref } from '@/components/shared/InvoiceLink'
import { PaymentsTable } from '@/components/shared/PaymentsTable'
import type { Payment } from '@/lib/types'

afterEach(cleanup)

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
})
