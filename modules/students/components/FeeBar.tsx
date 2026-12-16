import { money } from '@/lib/formatters'
import { differenceRupees } from '@/lib/money'

/** One part of the bar. Hovering it thickens it, fades the other part and names the amount. */
function Segment({ label, share, color }: { label: string; share: number; color: string }) {
  return (
    <span className="group/part flex min-w-1.5 items-center" style={{ flexGrow: share, flexBasis: 0 }}>
      <span
        className={`h-2 w-full rounded-full transition-all duration-200 group-hover/bar:opacity-35 group-hover/part:h-3.5 group-hover/part:opacity-100! ${color}`}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-[11px] font-semibold text-[var(--text)] shadow-md group-hover/part:block"
      >
        {label} · {Math.round(share * 100)}%
      </span>
    </span>
  )
}

/** A fee split into what has been paid (green) and what is still due (amber). */
export function FeeSplitBar({ total, paid }: { total: number; paid: number }) {
  const due = Math.max(0, differenceRupees(total, paid))
  const paidShare = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 1

  return (
    <div
      role="img"
      aria-label={`${money(paid)} paid of ${money(total)}`}
      className="group/bar relative flex h-4 w-full items-stretch gap-0.5"
    >
      {paidShare > 0 && <Segment label={`Paid ${money(paid)}`} share={paidShare} color="bg-emerald-500" />}
      {paidShare < 1 && <Segment label={`Due ${money(due)}`} share={1 - paidShare} color="bg-amber-400" />}
    </div>
  )
}

/** A student's fee in one cell: what is still due, the total, and the split bar. */
export function FeeBar({ total, paid }: { total: number; paid: number }) {
  const due = Math.max(0, differenceRupees(total, paid))

  return (
    <div className="w-full min-w-[10rem] max-w-[15rem]">
      <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
        <span className={`text-sm font-bold ${due > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
          {due > 0 ? `${money(due)} due` : 'Fully paid'}
        </span>
        <span className="text-xs font-medium tabular-nums text-slate-500">
          {due > 0 ? `of ${money(total)}` : money(total)}
        </span>
      </div>
      <div className="mt-0.5">
        <FeeSplitBar total={total} paid={paid} />
      </div>
    </div>
  )
}
