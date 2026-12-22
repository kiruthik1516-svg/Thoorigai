import { formatINR, paiseToRupees, rupeesToPaise } from '@/lib/money'
import { MAX_PAYMENT_PARTS, PAYMENT_METHODS } from '@/lib/payment-methods'

/**
 * The rows of a payment made in more than one way (3,000 cash + 3,000 GPay), as the Record payment and
 * enrolment forms hold them while the person types. Amounts stay text until they are checked; every sum is
 * done in paise so 0.1 + 0.2 never decides whether a payment adds up.
 *
 * The forms keep the whole payment amount in their own field. These rows only say how it was paid.
 */
export type SplitRow = { key: string; method: string; amount: string; reference: string }

/** What the API takes for one way of paying (rupees). */
export type SplitPartInput = { method: string; amount: number; transactionId?: string }

const MAX_REFERENCE_LENGTH = 100

let keySeq = 0
const nextKey = () => `part-${++keySeq}`

/** Whole paise typed as rupees ("3000", "3000.5"); 0 when blank, NaN when it is not an amount. */
export function paiseOf(text: string): number {
  const value = text.trim()
  if (!value) return 0
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return Number.NaN
  return rupeesToPaise(Number(value))
}

/** Paise as the text of a rupee amount: 300000 → "3000", 300050 → "3000.5". */
export function rupeeText(paise: number): string {
  return String(paiseToRupees(paise))
}

const known = (value: number) => (Number.isFinite(value) ? value : 0)
const allocated = (rows: SplitRow[]) => rows.reduce((sum, row) => sum + known(paiseOf(row.amount)), 0)

/** The usual pairs first: cash beside UPI is what most split payments are. */
const SUGGESTED_ORDER = ['Cash', 'UPI', ...PAYMENT_METHODS.filter((method) => method !== 'Cash' && method !== 'UPI')]

/** The first method that no row uses yet; a method may be used twice only when all five already are. */
function unusedMethod(used: string[]): string {
  return SUGGESTED_ORDER.find((method) => !used.includes(method)) ?? SUGGESTED_ORDER[0]
}

/** The last row takes whatever the others leave, so one number typed is enough for two methods. */
export function balanceLast(rows: SplitRow[], totalRupees: number): SplitRow[] {
  if (rows.length < 2) return rows
  const last = rows.length - 1
  const others = rows.slice(0, last).reduce((sum, row) => sum + known(paiseOf(row.amount)), 0)
  const left = Math.max(0, rupeesToPaise(totalRupees) - others)
  return rows.map((row, index) => (index === last ? { ...row, amount: left > 0 ? rupeeText(left) : '' } : row))
}

/** Two rows to start with, sharing the amount equally: the usual 3,000 + 3,000 is then no typing at all. */
export function startSplit(totalRupees: number, firstMethod: string): SplitRow[] {
  const rows: SplitRow[] = [
    { key: nextKey(), method: firstMethod, amount: '', reference: '' },
    { key: nextKey(), method: unusedMethod([firstMethod]), amount: '', reference: '' },
  ]
  return shareEvenly(rows, totalRupees)
}

/** Every row gets an equal share; the paise that do not divide go to the first rows. */
export function shareEvenly(rows: SplitRow[], totalRupees: number): SplitRow[] {
  const total = rupeesToPaise(totalRupees)
  if (rows.length === 0 || total <= 0) return rows.map((row) => ({ ...row, amount: '' }))
  const base = Math.floor(total / rows.length)
  const extra = total - base * rows.length
  return rows.map((row, index) => ({ ...row, amount: rupeeText(base + (index < extra ? 1 : 0)) }))
}

/** Typing an amount in any row but the last re-balances the last row. */
export function editAmount(rows: SplitRow[], index: number, text: string, totalRupees: number): SplitRow[] {
  const next = rows.map((row, i) => (i === index ? { ...row, amount: text } : row))
  return index === rows.length - 1 ? next : balanceLast(next, totalRupees)
}

export function editRow(rows: SplitRow[], index: number, patch: Partial<Pick<SplitRow, 'method' | 'reference'>>) {
  return rows.map((row, i) => (i === index ? { ...row, ...patch } : row))
}

/** A new row for a method not used yet, with whatever is still unallocated. */
export function addRow(rows: SplitRow[], totalRupees: number): SplitRow[] {
  if (rows.length >= MAX_PAYMENT_PARTS) return rows
  const left = rupeesToPaise(totalRupees) - allocated(rows)
  return [
    ...rows,
    {
      key: nextKey(),
      method: unusedMethod(rows.map((row) => row.method)),
      amount: left > 0 ? rupeeText(left) : '',
      reference: '',
    },
  ]
}

export function removeRow(rows: SplitRow[], index: number, totalRupees: number): SplitRow[] {
  return balanceLast(
    rows.filter((_, i) => i !== index),
    totalRupees,
  )
}

export type SplitSummary = {
  allocatedPaise: number
  /** Positive: still to allocate. Negative: allocated more than the payment. */
  remainingPaise: number
  /** Why the payment cannot be recorded yet, or null when it can. */
  error: string | null
}

export function splitSummary(rows: SplitRow[], totalRupees: number): SplitSummary {
  const allocatedPaise = allocated(rows)
  const remainingPaise = rupeesToPaise(totalRupees) - allocatedPaise
  const show = (paise: number) => formatINR(Math.abs(paise), Math.abs(paise) % 100 ? 2 : 0)
  let error: string | null = null
  if (rows.length < 2) error = 'Add at least two payment methods, or turn the split off.'
  else if (rows.some((row) => !(paiseOf(row.amount) > 0))) error = 'Enter an amount above ₹0 for every payment method.'
  else if (rows.some((row) => row.reference.trim().length > MAX_REFERENCE_LENGTH))
    error = `A reference can be at most ${MAX_REFERENCE_LENGTH} characters.`
  else if (remainingPaise > 0) error = `${show(remainingPaise)} is still to be allocated.`
  else if (remainingPaise < 0) error = `The methods add up to ${show(remainingPaise)} more than the payment.`
  return { allocatedPaise, remainingPaise, error }
}

/** The parts to send, once the summary has no error. */
export function splitParts(rows: SplitRow[]): SplitPartInput[] {
  return rows.map((row) => ({
    method: row.method,
    amount: paiseToRupees(known(paiseOf(row.amount))),
    ...(row.reference.trim() ? { transactionId: row.reference.trim() } : {}),
  }))
}
