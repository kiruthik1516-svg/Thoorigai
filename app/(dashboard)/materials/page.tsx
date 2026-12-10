import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { requirePermission } from '@/lib/auth/current-profile'
import { createClient } from '@/lib/supabase/server'
import { listCourseCategories } from '@/modules/courses/service'
import { MaterialsDirectory } from '@/modules/materials/components/MaterialsDirectory'
import { MATERIALS_VIEW_COOKIE, parseViewMode } from '@/lib/view-mode'

export const metadata: Metadata = { title: 'Course materials' }

export default async function MaterialsPage() {
  await requirePermission('materials', 'read')
  const initialView = parseViewMode((await cookies()).get(MATERIALS_VIEW_COOKIE)?.value)
  const supabase = await createClient()

  const [categories, { data: courses, error }] = await Promise.all([
    listCourseCategories(),
    supabase
      .from('courses')
      .select(
        'id, name, duration, category_id, category:course_categories(id, name, duration), course_materials(count)',
      )
      .order('name')
      .limit(200),
  ])

  if (error) throw error

  const items = (courses ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    duration: c.duration == null ? '' : String(c.duration),
    categoryId: c.category_id ? String(c.category_id) : null,
    categoryName: c.category?.name ? String(c.category.name) : null,
    materialsCount:
      Array.isArray(c.course_materials) && c.course_materials[0] ? Number(c.course_materials[0].count) : 0,
  }))

  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">LEARNING RESOURCES</p>
          <h1>Course materials</h1>
          <p className="subcopy">Pick a course to view, download or manage its files.</p>
        </div>
      </div>
      {items.length ? (
        <MaterialsDirectory courses={items} categories={categories} initialView={initialView} />
      ) : (
        <section className="panel p-6">
          <h2>No courses yet</h2>
          <p>Create a course before adding learning materials.</p>
          <Link href="/courses" className="btn-primary mt-3 inline-flex">
            Go to courses
          </Link>
        </section>
      )}
    </div>
  )
}
