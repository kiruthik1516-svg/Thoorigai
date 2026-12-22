/**
 * The one list of payment methods for the whole app: the payment form, the invoice editor, the
 * reports chart and the server validation all read it. The database accepts the same values
 * (payments_method_check), and `Other` covers imported opening balances.
 */
export const PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque'] as const
export const OTHER_PAYMENT_METHOD = 'Other'
export const ALL_PAYMENT_METHODS = [...PAYMENT_METHODS, OTHER_PAYMENT_METHOD] as const

/**
 * What `payments.method` says when one payment was made in more than one way (3,000 cash and 3,000
 * GPay). It is never a method you pick: the ways of paying are the payment's parts.
 */
export const SPLIT_PAYMENT_METHOD = 'Split'

/** The most ways one payment can be made in (the database enforces the same limit). */
export const MAX_PAYMENT_PARTS = 5

export type PaymentMethodName = (typeof ALL_PAYMENT_METHODS)[number]

const ALIASES: Record<string, PaymentMethodName> = {
  upi: 'UPI',
  gpay: 'UPI',
  'google pay': 'UPI',
  phonepe: 'UPI',
  paytm: 'UPI',
  qr: 'UPI',
  'bank transfer': 'Bank Transfer',
  'online transfer': 'Bank Transfer',
  online: 'Bank Transfer',
  neft: 'Bank Transfer',
  rtgs: 'Bank Transfer',
  imps: 'Bank Transfer',
  cash: 'Cash',
  card: 'Card',
  'debit card': 'Card',
  'credit card': 'Card',
  pos: 'Card',
  cheque: 'Cheque',
  check: 'Cheque',
  dd: 'Cheque',
  'demand draft': 'Cheque',
  other: 'Other',
  'initial payment': 'Other',
}

/** Maps a stored or typed method onto the canonical list; anything unknown counts as Other. */
export function normalizePaymentMethod(method: string | null | undefined): PaymentMethodName {
  const key = String(method ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
  return ALIASES[key] ?? OTHER_PAYMENT_METHOD
}

/** True when the text names a known method (directly or through a common alias). */
export function isKnownPaymentMethod(method: string | null | undefined): boolean {
  const key = String(method ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
  return key in ALIASES
}
