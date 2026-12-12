'use client'

import Link from 'next/link'
import { ModernTable } from '@/components/ui/ModernTable'
import type { CategoryMixRow } from '@/modules/dashboard/category-mix'

/** Students per course category, with the courses in each. Shared by the admin and staff dashboards. */
export function CourseMixPanel({ rows, coursesLink = true }: { rows: CategoryMixRow[]; coursesLink?: boolean }) {
  return (
    <section className="panel mt-6 overflow-hidden">
      <div className="panel-header">
        <div>
          <h2>Course mix</h2>
          <p className="text-xs text-[var(--mute)] mt-0.5">Students in each course category</p>
        </div>
        {coursesLink && (
          <Link href="/courses" className="tap-link text-xs font-semibold text-[var(--g1)] hover:underline">
            View courses
          </Link>
        )}
      </div>
      <div className="p-4 pt-1 overflow-hidden">
        <ModernTable
          label="Students per course category"
          columns={[
            { header: 'Category', align: 'left', className: 'w-[22%]' },
            { header: 'Courses', align: 'left', className: 'w-[48%]' },
            { header: 'Duration', align: 'left', className: 'w-[15%]' },
            { header: 'Students', align: 'right', className: 'w-[15%]' },
          ]}
          rows={rows.map((row) => ({
            id: row.id,
            cells: [
              <span key="name" className="font-semibold text-[var(--text-heading)]">
                {row.name}
              </span>,
              <span key="courses" className="text-xs text-[var(--text)]" title={row.courseNames.join(', ')}>
                {row.courseNames.length === 0 ? (
                  <span className="text-[var(--mute)]">—</span>
                ) : (
                  <>
                    <span className="font-semibold text-[var(--text-heading)]">
                      {row.courseNames.length} {row.courseNames.length === 1 ? 'course' : 'courses'}
                    </span>
                    <span className="block text-[11px] text-[var(--mute)]">
                      {row.courseNames.slice(0, 2).join(', ')}
                      {row.courseNames.length > 2 ? ` +${row.courseNames.length - 2} more` : ''}
                    </span>
                  </>
                )}
              </span>,
              <span key="dur" className="text-xs text-[var(--mute)] font-medium">
                {row.duration || '—'}
              </span>,
              <span key="count" className="font-bold text-[var(--text-heading)] tabular-nums block text-right">
                {row.studentCount}
              </span>,
            ],
          }))}
          emptyMessage="No course categories yet."
        />
      </div>
    </section>
  )
}
