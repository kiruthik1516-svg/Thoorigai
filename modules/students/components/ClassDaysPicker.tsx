'use client'

import { DEFAULT_CLASS_DAYS, SIX_DAY_CLASS_DAYS, formatClassDays, normalizeClassDays } from '@/lib/batch-schedule'

const DAYS = [
  { value: 1, short: 'Mon', full: 'Monday' },
  { value: 2, short: 'Tue', full: 'Tuesday' },
  { value: 3, short: 'Wed', full: 'Wednesday' },
  { value: 4, short: 'Thu', full: 'Thursday' },
  { value: 5, short: 'Fri', full: 'Friday' },
  { value: 6, short: 'Sat', full: 'Saturday' },
  { value: 7, short: 'Sun', full: 'Sunday' },
]

const sameDays = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((d, i) => d === b[i])

/**
 * The weekdays a student attends. The batch end date counts back to the last of these, so a Monday–Friday course
 * never ends on a weekend. At least one day stays selected.
 */
export function ClassDaysPicker({
  value,
  onChange,
}: {
  value: readonly number[]
  onChange: (days: number[]) => void
}) {
  const days = normalizeClassDays(value)
  const toggle = (day: number) => {
    if (days.includes(day)) {
      if (days.length > 1) onChange(days.filter((d) => d !== day))
    } else {
      onChange([...days, day].sort((a, b) => a - b))
    }
  }
  const preset = (label: string, set: readonly number[]) => (
    <button
      type="button"
      onClick={() => onChange([...set])}
      aria-pressed={sameDays(days, set)}
      className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
        sameDays(days, set)
          ? 'border-[var(--g1)] bg-[var(--g4)] text-[var(--g1b)]'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div data-testid="class-days">
      <div role="group" aria-label="Class days" className="flex flex-wrap items-center gap-1.5">
        {DAYS.map((day) => {
          const on = days.includes(day.value)
          return (
            <button
              key={day.value}
              type="button"
              onClick={() => toggle(day.value)}
              aria-pressed={on}
              aria-label={day.full}
              title={day.full}
              className={`h-9 min-w-12 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                on
                  ? 'border-[var(--g1)] bg-[var(--g1)] text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {day.short}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {preset('Mon–Fri', DEFAULT_CLASS_DAYS)}
        {preset('Mon–Sat', SIX_DAY_CLASS_DAYS)}
        <span>
          Classes: <strong className="text-slate-700">{formatClassDays(days)}</strong>
        </span>
      </div>
    </div>
  )
}
