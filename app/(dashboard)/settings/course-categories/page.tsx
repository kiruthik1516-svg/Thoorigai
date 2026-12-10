import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { listCourseCategories } from '@/modules/courses/service'
import { CourseCategoriesManager } from '@/modules/courses/components/CourseCategoriesManager'

export const metadata: Metadata = { title: 'Course categories' }

export default async function CourseCategoriesSettingsPage() {
  const profile = await requirePermission('catalog', 'update')
  const categories = await listCourseCategories()

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Course categories</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            Category tiers and their standard durations, e.g. Essential 1.5 Months, Elite 3 Months.
          </p>
        </div>
      </div>
      <CourseCategoriesManager initialCategories={categories} canManage={can(profile.role, 'catalog', 'update')} />
    </div>
  )
}
