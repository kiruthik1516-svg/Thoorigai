import { money } from '@/lib/formatters'
import { differenceRupees } from '@/lib/money'

/** A student's fee in one cell: what is still due, the total, and a bar split into paid and due. */
export function FeeBar({ total, paid }: { total: number; paid: number }) {
  const due = Math.max(0, differenceRupees(total, paid))
  const paidShare = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 1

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
      <div
        role="img"
        aria-label={`${money(paid)} paid of ${money(total)}`}
        className="mt-1.5 flex h-2 w-full gap-0.5 overflow-hidden rounded-full"
      >
        {paidShare > 0 && <span className="h-full bg-emerald-500" style={{ width: `${paidShare * 100}%` }} />}
        {paidShare < 1 && <span className="h-full flex-1 bg-amber-400" />}
      </div>
    </div>
  )
}
