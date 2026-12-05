import { amountInWords as amountInWordsPaise, formatINR, rupeesToPaise } from '@/lib/money'

/** Compatibility adapter for existing UI fields that are still stored in rupees. */
export function money(rupees: number): string {
  return formatINR(rupeesToPaise(rupees), 0)
}

/** Compatibility adapter for invoice data that is still supplied in rupees. */
export function amountInWords(rupees: number): string {
  return amountInWordsPaise(rupeesToPaise(rupees))
}

/**
 * A phone number worth showing, or null. Some records hold a placeholder such as "0000000000" because the number
 * was not known when the student was added; show those as missing, not as a number to call.
 */
export function knownPhone(phone: string | null | undefined): string | null {
  const value = phone?.trim() ?? ''
  const digits = value.replace(/\D/g, '')
  return digits && !/^0+$/.test(digits) ? value : null
}
