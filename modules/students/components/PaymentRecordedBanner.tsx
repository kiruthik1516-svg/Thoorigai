'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, Plus, Receipt, X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { invoiceHref } from '@/components/shared/InvoiceLink'
import { money } from '@/lib/formatters'
import { isSplitPayment, paymentMethodLabel, paymentPartLines } from '@/lib/payment-parts'
import type { Payment } from '@/lib/types'

export type RecordedPaymentNotice = { invoice: string | null }

/**
 * The Record payment page sends the person to the student with `?paymentSuccess=true&invoice=INV…`. This reads
 * that once, into state, and then takes the two flags out of the address: a refresh, the back button or a
 * shared link then does not announce a payment that was recorded minutes ago.
 */
export function useRecordedPaymentNotice(): RecordedPaymentNotice | null {
  const searchParams = useSearchParams()
  const [notice] = useState<RecordedPaymentNotice | null>(() =>
    searchParams?.get('paymentSuccess') === 'true' ? { invoice: searchParams.get('invoice') } : null,
  )
  useEffect(() => {
    if (!notice) return
    const url = new URL(window.location.href)
    url.searchParams.delete('paymentSuccess')
    url.searchParams.delete('invoice')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }, [notice])
  return notice
}

type PaymentRecordedBannerProps = {
  /** The invoice number from the address, which names the payment even when the payment itself is not in the list. */
  invoice: string | null
  /** The payment just recorded, when it is among the student's payments. */
  payment?: Payment
  registerId: number
  /** What the student still owes now, in rupees. */
  balance: number
  /** Whether the signed-in role may record another payment. */
  canRecordAnother: boolean
  onDismiss: () => void
}

/**
 * What the student's page says right after a payment was recorded: how much, how it was paid, which invoice,
 * what is left, and the two things people do next (open the invoice, record another payment).
 */
export function PaymentRecordedBanner({
  invoice,
  payment,
  registerId,
  balance,
  canRecordAnother,
  onDismiss,
}: PaymentRecordedBannerProps) {
  const invoiceNumber = payment?.invoice || invoice
  const paidBy = payment
    ? isSplitPayment(payment)
      ? paymentPartLines(payment).join(' + ')
      : paymentMethodLabel(payment)
    : null

  return (
    <div
      role="region"
      aria-label="Payment recorded"
      className="animate-in fade-in flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-xs duration-200 sm:flex-row sm:items-start"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="shrink-0 rounded-xl bg-emerald-100 p-2 text-emerald-700">
          <CheckCircle2 size={20} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <strong className="block text-sm font-bold text-emerald-950">Payment recorded</strong>
          {payment ? (
            <p className="text-xs text-emerald-900">
              <span className="font-bold">{money(payment.amount)}</span> received
              {invoiceNumber && (
                <>
                  {' '}
                  · Invoice <span className="font-mono font-semibold">{invoiceNumber}</span>
                </>
              )}
            </p>
          ) : (
            <p className="text-xs text-emerald-900">
              {invoiceNumber
                ? `Tax invoice ${invoiceNumber} has been issued.`
                : 'The instalment has been credited to this account.'}
            </p>
          )}
          {paidBy && <p className="text-xs text-emerald-900">Paid by {paidBy}</p>}
          <p className="text-xs font-semibold text-emerald-900">
            {balance > 0 ? `${money(balance)} left to pay.` : 'Fully paid. Nothing left to pay.'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {invoiceNumber && (
          <Link
            href={invoiceHref(invoiceNumber)}
            className={buttonVariants({
              variant: 'default',
              size: 'sm',
              className: 'bg-emerald-700 text-xs font-bold text-white hover:bg-emerald-800',
            })}
          >
            <Receipt size={14} className="mr-1.5" />
            <span>Open invoice</span>
          </Link>
        )}
        {canRecordAnother && balance > 0 && (
          <Link
            href={`/invoices/record?studentId=${registerId}`}
            className={buttonVariants({ variant: 'outline', size: 'sm', className: 'text-xs font-semibold' })}
          >
            <Plus size={14} className="mr-1.5" />
            <span>Record another payment</span>
          </Link>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer rounded-lg p-1 text-emerald-600 hover:bg-emerald-100"
          aria-label="Dismiss banner"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
