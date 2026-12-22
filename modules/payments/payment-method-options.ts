import { Banknote, CreditCard, FileText, Landmark, Wallet } from 'lucide-react'
import type { PAYMENT_METHODS } from '@/lib/payment-methods'

export type PaymentMethodOption = {
  id: (typeof PAYMENT_METHODS)[number]
  label: string
  desc: string
  icon: typeof Wallet
}

/**
 * How each payment method is shown (name, one-line hint, icon). Same methods, same order as
 * lib/payment-methods, which the reports chart and the server use: the Record payment cards and the rows of a
 * split payment both read this, so a method looks the same wherever it is picked.
 */
export const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  { id: 'UPI', label: 'UPI / QR', desc: 'GPay, PhonePe, Paytm', icon: Wallet },
  { id: 'Bank Transfer', label: 'Bank Transfer', desc: 'NEFT / RTGS / IMPS', icon: Landmark },
  { id: 'Cash', label: 'Cash in Counter', desc: 'Front desk receipt', icon: Banknote },
  { id: 'Card', label: 'Debit / Credit', desc: 'POS Terminal', icon: CreditCard },
  { id: 'Cheque', label: 'Cheque / DD', desc: 'Bank clearance', icon: FileText },
]

/** The option for a method name, or the first one when the name is unknown. */
export function paymentMethodOption(method: string): PaymentMethodOption {
  return PAYMENT_METHOD_OPTIONS.find((option) => option.id === method) ?? PAYMENT_METHOD_OPTIONS[0]
}
