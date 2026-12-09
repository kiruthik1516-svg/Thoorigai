import { formatINR } from '@/lib/money/format'

/**
 * Columns that hold money, per audited table. The database stores them as
 * integer paise, so the log shows them as rupees (80000 -> ₹800), the way the
 * rest of the app does.
 */
const MONEY_FIELDS: Record<string, ReadonlySet<string>> = {
  students: new Set(['total', 'paid']),
  courses: new Set(['fee']),
  payments: new Set(['amount', 'cgst', 'sgst', 'grand_total', 'taxable_value']),
}

export function isMoneyField(table: string, field: string): boolean {
  return MONEY_FIELDS[table]?.has(field) ?? false
}

/** A recorded value for the log: money as rupees, everything else as plain text. */
export function formatAuditValue(table: string, field: string, value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (isMoneyField(table, field)) {
    const paise = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
    if (Number.isSafeInteger(paise)) return formatINR(paise, paise % 100 === 0 ? 0 : 2)
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
