import { BookOpen, Clock } from 'lucide-react'
import { CategoryBadge } from '@/components/CategoryBadge'
import type { Course } from '@/lib/types'
import { money } from '@/lib/formatters'
import { calculateGstForRupees } from '@/lib/money'

export function CoursesTable({
  courses,
  gstRate,
  onOpen,
  showCategory = true,
}: {
  courses: Course[]
  gstRate: number
  onOpen: (course: Course) => void
  /** Off when one category tab is open: every row would repeat the tab's own name. */
  showCategory?: boolean
}) {
  // "GST included" on every row says nothing the page note does not; the column returns when a course differs.
  const showGst = courses.some((c) => !c.gstInclusive)
  const columns = 3 + (showCategory ? 1 : 0) + (showGst ? 1 : 0)
  const width = { course: 28, category: 15, duration: 12, gst: 13, description: 20, fee: 12 }
  const spare =
    100 -
    Object.values(width).reduce((sum, w) => sum + w, 0) +
    (showCategory ? 0 : width.category) +
    (showGst ? 0 : width.gst)
  return (
    <div
      className="stack-table pin-col-1 overflow-x-auto w-full bg-[var(--card)]"
      role="region"
      aria-label="Course list"
      tabIndex={0}
    >
      <table className="w-full min-w-[680px] text-left text-xs" style={{ whiteSpace: 'normal' }}>
        <thead className="bg-[var(--panel)] border-b border-[var(--border)] text-[var(--mute)] font-bold uppercase tracking-wider text-[11px]">
          <tr>
            <th className="py-3.5 px-4" style={{ width: `${width.course + spare / 2}%` }}>
              Course
            </th>
            {showCategory && (
              <th className="py-3.5 px-4" style={{ width: `${width.category}%` }}>
                Category
              </th>
            )}
            <th className="py-3.5 px-4" style={{ width: '12%' }}>
              Duration
            </th>
            {showGst && (
              <th className="py-3.5 px-4" style={{ width: `${width.gst}%` }}>
                GST
              </th>
            )}
            <th className="py-3.5 px-4 hidden md:table-cell" style={{ width: `${width.description + spare / 2}%` }}>
              Description
            </th>
            <th className="py-3.5 px-4 text-right" style={{ width: '12%', whiteSpace: 'nowrap' }}>
              Fee {gstRate > 0 ? `(${gstRate}% GST)` : ''}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {courses.length === 0 ? (
            <tr>
              <td colSpan={columns + 2} className="text-center py-12 text-[var(--mute)]">
                <BookOpen size={32} className="mx-auto text-[var(--mute)] mb-2" />
                <p className="font-bold text-[var(--text)]">No courses match.</p>
                <p className="text-xs text-[var(--mute)] mt-1">Try another category or a different search.</p>
              </td>
            </tr>
          ) : (
            courses.map((c) => {
              const isInclusive = Boolean(c.gstInclusive)
              const courseBreakdown = calculateGstForRupees(c.fee, gstRate, isInclusive)
              const courseBase = courseBreakdown.taxableAmount
              const courseGst = courseBreakdown.gstAmount
              const courseTotal = courseBreakdown.totalAmount

              return (
                <tr
                  key={c.id}
                  className="cursor-pointer hover:bg-[var(--panel)] transition-colors group"
                  onClick={() => onOpen(c)}
                >
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                        style={{ background: 'var(--panel)', color: 'var(--g1)' }}
                      >
                        <BookOpen size={16} />
                      </div>
                      <div className="min-w-0">
                        <strong className="block font-bold text-[var(--text)] group-hover:text-[var(--g1)] transition-colors leading-snug">
                          {c.name}
                        </strong>
                        <small className="block text-[var(--mute)] font-mono text-xs">{c.id}</small>
                      </div>
                    </div>
                  </td>
                  {showCategory && (
                    <td className="py-3.5 px-4">
                      {c.categoryName ? (
                        <CategoryBadge categoryName={c.categoryName} />
                      ) : (
                        <span className="text-xs text-[var(--mute)] italic">Unassigned</span>
                      )}
                    </td>
                  )}
                  <td className="py-3.5 px-4" style={{ whiteSpace: 'nowrap' }}>
                    <div className="flex items-center gap-1.5 text-[var(--text)] text-xs font-semibold">
                      <Clock size={13} className="text-[var(--mute)] shrink-0" />
                      <span className={c.duration ? '' : 'text-[var(--mute)] font-normal'}>
                        {c.duration || 'Not set'}
                      </span>
                    </div>
                  </td>
                  {showGst && (
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs ${isInclusive ? 'text-[var(--mute)]' : 'font-semibold text-amber-700'}`}
                      >
                        {isInclusive ? 'GST included' : 'GST extra'}
                      </span>
                    </td>
                  )}
                  <td className="py-3.5 px-4 hidden md:table-cell">
                    {c.description ? (
                      <p className="text-[var(--mute)] text-xs line-clamp-2 leading-relaxed" title={c.description}>
                        {c.description}
                      </p>
                    ) : (
                      <p className="text-[var(--mute)] text-xs italic opacity-70">No description yet</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="text-sm font-bold text-[var(--text)] leading-tight whitespace-nowrap">
                      {money(courseTotal)}
                    </div>
                    {gstRate > 0 && (
                      <div className="text-[11px] text-[var(--mute)] mt-0.5">
                        {isInclusive ? (
                          <>
                            Base: {money(courseBase)} <span>({money(courseGst)} GST incl.)</span>
                          </>
                        ) : (
                          <>
                            Base: {money(c.fee)} <span>+{money(courseGst)}</span>
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
