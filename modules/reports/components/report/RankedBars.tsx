export type RankedBarRow = { label: string; count: number; sharePct: number }

/** A ranked list of horizontal bars with the full label, count and share beside each. */
export function RankedBars({ rows, unit, ariaLabel }: { rows: RankedBarRow[]; unit: string; ariaLabel: string }) {
  const max = Math.max(...rows.map((r) => r.count), 1)
  return (
    <ul className="flex flex-col gap-3 p-4 sm:p-5" aria-label={ariaLabel}>
      {rows.map((row) => (
        <li key={row.label} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="min-w-0 font-semibold text-[var(--text-heading)]" title={row.label}>
              {row.label}
            </span>
            <span className="shrink-0 tabular-nums text-[var(--mute)]">
              <strong className="text-[var(--ink)]">{row.count}</strong> {row.count === 1 ? unit : `${unit}s`} ·{' '}
              {row.sharePct}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--panel)]" aria-hidden>
            <div
              className="h-full rounded-full bg-[var(--g1)]"
              style={{ width: `${Math.max(2, Math.round((row.count / max) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
