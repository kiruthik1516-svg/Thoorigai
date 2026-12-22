'use client'

import { Plus, X } from 'lucide-react'
import { money } from '@/lib/formatters'
import { paiseToRupees } from '@/lib/money'
import { MAX_PAYMENT_PARTS, PAYMENT_METHODS } from '@/lib/payment-methods'
import { addRow, editAmount, editRow, removeRow, shareEvenly, splitSummary, type SplitRow } from '@/lib/payment-split'

const CONTROL =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500'

type SplitPaymentToggleProps = {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** "Paid in more than one way" switch, shown under the single method picker. */
export function SplitPaymentToggle({ id, checked, onChange }: SplitPaymentToggleProps) {
  return (
    <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
      />
      <span>Paid in more than one way (for example part cash, part UPI)</span>
    </label>
  )
}

type SplitPaymentRowsProps = {
  rows: SplitRow[]
  /** The whole payment, in rupees: what the rows must add up to. */
  total: number
  onChange: (rows: SplitRow[]) => void
  /** Keeps the ids of two editors on one page apart. */
  idPrefix?: string
}

/**
 * The ways one payment was made: a method, an amount and an optional reference per row. The last row
 * takes whatever the others leave, so for a half-and-half payment one number is enough.
 */
export function SplitPaymentRows({ rows, total, onChange, idPrefix = 'split' }: SplitPaymentRowsProps) {
  const summary = splitSummary(rows, total)
  const balanced = summary.error === null
  const tone = balanced
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : summary.remainingPaise < 0
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : 'border-amber-200 bg-amber-50 text-amber-800'

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      {rows.map((row, index) => {
        const number = index + 1
        return (
          <div key={row.key} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1.2fr)_auto]">
            <select
              id={`${idPrefix}-method-${number}`}
              aria-label={`Payment method ${number}`}
              value={row.method}
              onChange={(e) => onChange(editRow(rows, index, { method: e.target.value }))}
              className={CONTROL}
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                ₹
              </span>
              <input
                id={`${idPrefix}-amount-${number}`}
                aria-label={`Amount for payment method ${number}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={row.amount}
                onChange={(e) => onChange(editAmount(rows, index, e.target.value, total))}
                className={`${CONTROL} pl-7`}
              />
            </div>
            <input
              id={`${idPrefix}-reference-${number}`}
              aria-label={`Reference for payment method ${number}`}
              type="text"
              maxLength={100}
              placeholder="Reference (optional)"
              value={row.reference}
              onChange={(e) => onChange(editRow(rows, index, { reference: e.target.value }))}
              className={CONTROL}
            />
            <button
              type="button"
              aria-label={`Remove payment method ${number}`}
              disabled={rows.length <= 2}
              onClick={() => onChange(removeRow(rows, index, total))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={rows.length >= MAX_PAYMENT_PARTS}
          onClick={() => onChange(addRow(rows, total))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={13} />
          Add another method
        </button>
        <button
          type="button"
          onClick={() => onChange(shareEvenly(rows, total))}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Split evenly
        </button>
      </div>

      <p className={`rounded-lg border px-3 py-2 text-xs font-semibold ${tone}`}>
        {summary.error ?? `${money(paiseToRupees(summary.allocatedPaise))} of ${money(total)} allocated`}
      </p>
    </div>
  )
}
