import type { CategoryStat } from './metrics'
import { money } from '@/lib/formatters'

export function CategoryPerformanceTiers({ categoryStats }: { categoryStats: CategoryStat[] }) {
  if (categoryStats.length === 0) return null
  return (
    <section className="panel mb-6 p-5">
      <div className="mb-4 border-b border-[var(--border)] pb-3">
        <h2 className="text-lg font-bold text-[var(--text-heading)]">Fees by course category</h2>
        <p className="text-xs text-[var(--mute)]">
          Students, course fees and how much of them has been collected, as of the end date.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {categoryStats.map((cat) => (
          <div
            key={cat.id}
            className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--text-heading)]">{cat.name}</h3>
                {cat.duration ? (
                  <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-xs font-semibold text-[var(--mute)]">
                    {cat.duration}
                  </span>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-b border-[var(--border)] pb-3">
                <div>
                  <span className="text-[11px] font-medium text-[var(--mute)]">Students</span>
                  <div className="mt-0.5 text-lg font-bold text-[var(--text-heading)]">{cat.studentCount}</div>
                  <span className="text-[11px] text-[var(--mute)]">{cat.enrollmentShare}% of all students</span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-[var(--mute)]">Collected</span>
                  <div className="mt-0.5 text-lg font-bold text-[var(--text-heading)]">{cat.collectionRate}%</div>
                  <span className="text-[11px] text-[var(--mute)]">of course fees</span>
                </div>
              </div>

              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-[var(--mute)]">
                  <dt>Course fees</dt>
                  <dd className="font-semibold tabular-nums text-[var(--ink)]">{money(cat.totalFees)}</dd>
                </div>
                <div className="flex justify-between text-[var(--mute)]">
                  <dt>Collected</dt>
                  <dd className="font-semibold tabular-nums text-[var(--ink)]">{money(cat.collected)}</dd>
                </div>
                <div className="flex justify-between text-[var(--mute)]">
                  <dt>Balance due</dt>
                  <dd className="font-semibold tabular-nums text-[var(--ink)]">{money(cat.outstanding)}</dd>
                </div>
              </dl>
            </div>

            <div
              className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--panel)]"
              role="img"
              aria-label={`${cat.collectionRate}% of ${cat.name} fees collected`}
            >
              <div
                className="h-full rounded-full bg-[var(--g1)]"
                style={{ width: `${Math.min(100, cat.collectionRate)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
