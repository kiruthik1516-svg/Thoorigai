'use client'

import { Plus, X } from 'lucide-react'
import { money } from '@/lib/formatters'
import { paiseToRupees, rupeesToPaise } from '@/lib/money'
import { MAX_PAYMENT_PARTS } from '@/lib/payment-methods'
import { pillClass, pillStyle, useSlidingPill } from '@/lib/hooks/useSlidingPill'
import {
  addRow,
  editAmount,
  editRow,
  paiseOf,
  removeRow,
  shareEvenly,
  splitSummary,
  type SplitRow,
} from '@/lib/payment-split'
import { PAYMENT_METHOD_OPTIONS, paymentMethodOption } from '../payment-method-options'

const CONTROL =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500'

/** One colour per row, so a row and its share of the allocation bar are easy to match up. */
const ROW_COLORS = ['bg-emerald-500', 'bg-sky-500', 'bg-amber-500', 'bg-violet-500', 'bg-rose-500']

type PaymentWaysSwitchProps = {
  split: boolean
  onChange: (split: boolean) => void
}

/** "One method | Split": whether the money was paid one way or in several (part cash, part UPI). */
export function PaymentWaysSwitch({ split, onChange }: PaymentWaysSwitchProps) {
  const { ref, pill } = useSlidingPill<HTMLDivElement>(split ? 'split' : 'one')
  const button = (isSplit: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={split === isSplit}
      onClick={() => onChange(isSplit)}
      className={`relative cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
        split === isSplit
          ? `text-white ${pill.measured ? '' : 'bg-[var(--g1)] shadow-xs'}`
          : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div
      ref={ref}
      role="group"
      aria-label="Paid one way or split across several"
      className="relative inline-flex shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--card)] p-1 shadow-xs"
    >
      <span aria-hidden="true" className={pillClass(pill)} style={pillStyle(pill)} />
      {button(false, 'One method')}
      {button(true, 'Split')}
    </div>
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
 * takes whatever the others leave, so for a half-and-half payment one number is enough. A bar under the
 * rows shows how the amount is divided and what is still left.
 */
export function SplitPaymentRows({ rows, total, onChange, idPrefix = 'split' }: SplitPaymentRowsProps) {
  const summary = splitSummary(rows, total)
  const balanced = summary.error === null
  const over = summary.remainingPaise < 0
  // The bar is the payment when the rows fall short, and the rows when they overshoot, so it never overflows.
  const scale = Math.max(rupeesToPaise(total), summary.allocatedPaise)

  // The rows lay out by the width of this box, not the screen: the same editor sits in a wide form and in the
  // narrow enrolment sidebar.
  return (
    <div className="@container space-y-3">
      <ul className="space-y-2.5" aria-label="Ways of paying">
        {rows.map((row, index) => {
          const number = index + 1
          const Icon = paymentMethodOption(row.method).icon
          return (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs @xl:grid-cols-[minmax(0,1.1fr)_9.5rem_minmax(0,1.2fr)_auto] @xl:items-center"
            >
              <div className="relative">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full ${ROW_COLORS[index % ROW_COLORS.length]}`}
                />
                <Icon
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-7 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <select
                  id={`${idPrefix}-method-${number}`}
                  aria-label={`Payment method ${number}`}
                  value={row.method}
                  onChange={(e) => onChange(editRow(rows, index, { method: e.target.value }))}
                  className={`${CONTROL} pl-12`}
                >
                  {PAYMENT_METHOD_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative col-span-2 @xl:col-span-1">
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
                className={`${CONTROL} col-span-2 @xl:col-span-1`}
              />
              <button
                type="button"
                aria-label={`Remove payment method ${number}`}
                disabled={rows.length <= 2}
                onClick={() => onChange(removeRow(rows, index, total))}
                className="col-start-2 row-start-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 @xl:col-start-auto @xl:row-start-auto"
              >
                <X size={14} />
              </button>
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={rows.length >= MAX_PAYMENT_PARTS}
          onClick={() => onChange(addRow(rows, total))}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={13} />
          Add another method
        </button>
        <button
          type="button"
          onClick={() => onChange(shareEvenly(rows, total))}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Split evenly
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          {rows.map((row, index) => {
            const paise = paiseOf(row.amount)
            const share = scale > 0 && Number.isFinite(paise) ? (paise / scale) * 100 : 0
            return (
              <span
                key={row.key}
                className={`h-full ${ROW_COLORS[index % ROW_COLORS.length]}`}
                style={{ width: `${share}%` }}
              />
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
          <span className="font-semibold text-slate-700">
            {`${money(paiseToRupees(summary.allocatedPaise))} of ${money(total)} allocated`}
          </span>
          <span
            className={`font-semibold ${balanced ? 'text-emerald-700' : over ? 'text-rose-700' : 'text-amber-700'}`}
          >
            {summary.error ?? 'Adds up'}
          </span>
        </div>
      </div>
    </div>
  )
}
