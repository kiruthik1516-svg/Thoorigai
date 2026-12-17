import Link from 'next/link'
import { BookOpen, Clock } from 'lucide-react'
import type { Course } from '@/lib/types'
import { money } from '@/lib/formatters'
import { calculateGstForRupees } from '@/lib/money'
import { CategoryBadge } from '@/components/CategoryBadge'

export function CoursesGrid({
  courses,
  gstRate,
  canUpdate,
  onOpen,
}: {
  courses: Course[]
  gstRate: number
  canUpdate: boolean
  onOpen: (course: Course) => void
}) {
  return (
    <div className="p-5" role="region" aria-label="Course grid">
      {courses.length === 0 ? (
        <div className="text-center py-12 text-[var(--mute)]">
          <BookOpen size={32} className="mx-auto text-[var(--mute)] mb-2" />
          <p className="font-bold text-[var(--text)]">No courses match.</p>
          <p className="text-xs text-[var(--mute)] mt-1">Try another category or a different search.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {courses.map((c) => {
            const isInclusive = Boolean(c.gstInclusive)
            const courseBreakdown = calculateGstForRupees(c.fee, gstRate, isInclusive)
            const courseGst = courseBreakdown.gstAmount
            const courseTotal = courseBreakdown.totalAmount

            return (
              <div
                key={c.id}
                className="relative bg-[var(--card)] border border-[var(--border)] rounded-[22px] p-5 shadow-xs hover:border-[var(--g1)] has-[:focus-visible]:border-[var(--g1)] transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <div className="flex flex-1 items-center gap-2.5 min-w-[10rem]">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                        style={{ background: 'var(--panel)', color: 'var(--g1)' }}
                      >
                        <BookOpen size={16} />
                      </div>
                      <div className="min-w-0">
                        <strong className="block font-bold text-[var(--text)] group-hover:text-[var(--g1)] transition-colors leading-snug line-clamp-2 [overflow-wrap:anywhere]">
                          {/* The whole card opens the course: this button stretches over it, so links inside stay separate controls. */}
                          <button
                            type="button"
                            onClick={() => onOpen(c)}
                            className="text-left after:absolute after:inset-0 after:rounded-[22px] after:content-[''] focus-visible:outline-none"
                          >
                            {c.name}
                          </button>
                        </strong>
                        <small className="block text-[var(--mute)] font-mono text-xs">{c.id}</small>
                      </div>
                    </div>
                    <span className="inline-flex items-center text-[11px] font-semibold text-[var(--text)] shrink-0">
                      {isInclusive ? 'GST included' : 'GST extra'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs mb-3">
                    <div className="flex items-center gap-1.5 text-[var(--text)] font-semibold">
                      <Clock size={13} className="text-[var(--mute)] shrink-0" />
                      <span className={c.duration ? '' : 'text-[var(--mute)] font-normal'}>
                        {c.duration || 'Not set'}
                      </span>
                    </div>
                    {c.categoryName ? (
                      <CategoryBadge categoryName={c.categoryName} />
                    ) : (
                      <span className="text-xs text-[var(--mute)] italic">Unassigned</span>
                    )}
                  </div>

                  <p className="text-[var(--mute)] text-xs line-clamp-2 leading-relaxed mb-3" title={c.description}>
                    {c.description || 'No description'}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--mute)] block">
                      Fee {gstRate > 0 ? `(${gstRate}% GST)` : ''}
                    </span>
                    <div className="text-base font-extrabold text-[var(--text)] leading-tight">
                      {money(courseTotal)}
                    </div>
                    {gstRate > 0 && (
                      <div className="text-[11px] text-[var(--mute)] mt-0.5">
                        {isInclusive ? <span>Incl. {money(courseGst)} GST</span> : <span>+{money(courseGst)} GST</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/courses/${encodeURIComponent(c.id)}/materials`}
                      className="relative z-10 inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-[var(--text)] bg-[var(--panel)] hover:bg-[var(--card)] border border-[var(--border)] rounded-full transition-colors"
                      title="Manage course materials and syllabus"
                    >
                      <BookOpen size={12} />
                      <span>Materials</span>
                    </Link>
                    {canUpdate && (
                      <span
                        className="pointer-events-none text-xs font-bold group-hover:underline"
                        style={{ color: 'var(--g1)' }}
                      >
                        Edit
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
