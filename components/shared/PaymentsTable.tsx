'use client'

import { useRouter } from 'next/navigation'
import { InvoiceLink, invoiceHref } from '@/components/shared/InvoiceLink'
import type { Payment } from '@/lib/types'
import { money } from '@/lib/formatters'

function formatPaymentType(p: Payment, index?: number): { title: string; isFull: boolean } {
  if (p.paymentType) {
    return {
      title: p.paymentType,
      isFull: p.paymentType.toLowerCase().includes('full'),
    }
  }

  if (
    p.customNote &&
    (p.customNote.includes('Part') || p.customNote.includes('Fees') || p.customNote.includes('installment'))
  ) {
    return {
      title: p.customNote,
      isFull: p.customNote.toLowerCase().includes('full'),
    }
  }

  if (p.instanceNumber) {
    const ord =
      p.instanceNumber === 1
        ? '1st'
        : p.instanceNumber === 2
          ? '2nd'
          : p.instanceNumber === 3
            ? '3rd'
            : `${p.instanceNumber}th`
    return {
      title: `${ord} Part Fees Payment`,
      isFull: false,
    }
  }

  if (index !== undefined) {
    const num = index + 1
    const ord = num === 1 ? '1st' : num === 2 ? '2nd' : num === 3 ? '3rd' : `${num}th`
    return {
      title: `${ord} Part Fees Payment`,
      isFull: false,
    }
  }

  return { title: 'Part Fees Payment', isFull: false }
}

/** Payments as a table. A row opens its invoice (click, or Enter on the invoice number), like the Invoices list. */
export function PaymentsTable({ payments, compact = false }: { payments: Payment[]; compact?: boolean }) {
  const router = useRouter()
  return (
    <div className="data-wrap stack-table" role="region" aria-label="Payments history table" tabIndex={0}>
      <table className="w-full table-auto" style={{ whiteSpace: 'normal' }}>
        <thead>
          <tr>
            <th style={{ width: compact ? '22%' : '20%' }}>Invoice</th>
            <th style={{ width: compact ? '30%' : '25%' }}>Payment</th>
            <th style={{ width: compact ? '24%' : '22%' }}>Student</th>
            {!compact && <th style={{ width: '15%' }}>Date</th>}
            <th className="align-right" style={{ width: compact ? '24%' : '18%', whiteSpace: 'nowrap' }}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {payments.length === 0 ? (
            <tr>
              <td colSpan={compact ? 4 : 5} className="text-center py-6 text-[var(--mute)] text-xs">
                No payment transactions recorded.
              </td>
            </tr>
          ) : (
            payments.map((p, index) => {
              const { title, isFull } = formatPaymentType(p, index)

              return (
                <tr
                  key={p.id}
                  onClick={() => router.push(invoiceHref(p.invoice || p.id))}
                  title={`Open invoice ${p.invoice || p.id}`}
                  className="cursor-pointer hover:bg-[var(--hover-bg)] transition-colors"
                >
                  <td className="mono" style={{ whiteSpace: 'nowrap', fontSize: '11px' }}>
                    <InvoiceLink invoice={p.invoice || p.id} />
                  </td>
                  <td>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                        isFull
                          ? 'border-[var(--g5)] bg-[var(--g4)] text-[var(--g1b)]'
                          : 'border-[var(--border)] bg-[var(--panel)] text-[var(--ink)]'
                      }`}
                    >
                      {title}
                    </span>
                  </td>
                  <td>
                    <strong className="block text-[var(--text-heading)] leading-snug truncate" title={p.student}>
                      {p.student}
                    </strong>
                    {compact && <small className="text-[var(--mute)] block text-[11px]">{p.date}</small>}
                  </td>
                  {!compact && <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{p.date}</td>}
                  <td className="align-right" style={{ whiteSpace: 'nowrap' }}>
                    {p.cancelledAt ? (
                      <span className="text-xs font-bold text-[var(--danger)]" title={p.cancelReason ?? 'Cancelled'}>
                        <s className="text-[var(--mute)]">{money(p.amount)}</s> Cancelled
                      </span>
                    ) : (
                      <span className="amount text-xs font-bold text-[var(--text-heading)]">{money(p.amount)}</span>
                    )}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
