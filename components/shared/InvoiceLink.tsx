'use client'

import Link from 'next/link'

/** Where an invoice opens. Every place that names an invoice goes here, so it opens the same way everywhere. */
export function invoiceHref(invoice: string): string {
  return `/invoices/${encodeURIComponent(invoice)}`
}

/**
 * The invoice number as a real link: the same look, and the same behaviour, in every list.
 * Click, keyboard, middle-click and "open in new tab" all work. Inside a clickable row it
 * stops the click reaching the row, so the invoice does not open twice.
 * `stretch` makes the link cover its nearest `relative` ancestor, for a whole-card click target.
 */
export function InvoiceLink({
  invoice,
  stretch = false,
  className = '',
}: {
  invoice: string
  stretch?: boolean
  className?: string
}) {
  return (
    <Link
      href={invoiceHref(invoice)}
      title={`Open invoice ${invoice}`}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex min-h-[28px] items-center font-mono text-xs font-semibold text-[var(--g1)] hover:underline ${
        stretch ? 'after:absolute after:inset-0 after:content-[""]' : ''
      } ${className}`}
    >
      {invoice}
    </Link>
  )
}
