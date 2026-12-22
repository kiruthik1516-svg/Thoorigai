import type { Payment, PaymentPart } from '@/lib/types'
import { SPLIT_PAYMENT_METHOD, normalizePaymentMethod } from '@/lib/payment-methods'
import { money } from '@/lib/formatters'

type PaymentLike = Pick<Payment, 'method' | 'amount' | 'transactionId' | 'parts'>

/**
 * The ways a payment was made, always at least one. A payment read without its parts (an older response,
 * a list that did not ask for them) counts as made the one way it says.
 */
export function paymentParts(payment: PaymentLike): PaymentPart[] {
  if (payment.parts?.length) return payment.parts
  return [
    {
      method: payment.method === SPLIT_PAYMENT_METHOD ? SPLIT_PAYMENT_METHOD : normalizePaymentMethod(payment.method),
      amount: payment.amount,
      ...(payment.transactionId ? { transactionId: payment.transactionId } : {}),
    },
  ]
}

/** True when the payment was made in more than one way (two UPI transfers count). */
export function isSplitPayment(payment: PaymentLike): boolean {
  return paymentParts(payment).length > 1
}

/**
 * How a payment was made, short enough for a list: "UPI", or "Cash + UPI" for a split. A payment made one way
 * shows its method exactly as stored, as lists always did.
 */
export function paymentMethodLabel(payment: PaymentLike): string {
  const parts = paymentParts(payment)
  if (parts.length <= 1) return payment.method === SPLIT_PAYMENT_METHOD ? 'Split' : payment.method
  return [...new Set(parts.map((part) => part.method))].join(' + ')
}

/** Each part with its amount, for the invoice and the confirmation: ["Cash ₹3,000", "UPI ₹3,000"]. */
export function paymentPartLines(payment: PaymentLike, format: (rupees: number) => string = money): string[] {
  return paymentParts(payment).map((part) => `${part.method} ${format(part.amount)}`)
}

/** The references of a payment's parts, one per part that has one: ["UPI: UTR-900"]. A single reference stands alone. */
export function paymentReferenceLines(payment: PaymentLike): string[] {
  const parts = paymentParts(payment)
  const withReference = parts.filter((part) => part.transactionId)
  if (parts.length <= 1) return withReference.map((part) => String(part.transactionId))
  return withReference.map((part) => `${part.method}: ${part.transactionId}`)
}
