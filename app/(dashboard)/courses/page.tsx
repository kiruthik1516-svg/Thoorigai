import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { getCachedGstCalculationSettings } from '@/modules/gst/service'
import { listCoursePage, listCourseCategories } from '@/modules/courses/service'
import { CoursesManagerClient } from '@/modules/courses/components/CoursesManagerClient'
import { parseListQuery } from '@/modules/shared/list-query'
import { can } from '@/lib/auth/permissions'

export const metadata: Metadata = { title: 'Courses' }

export default async function CoursesPage({ searchParams }: PageProps<'/courses'>) {
  const profile = await requirePermission('courses', 'read')
  const rawParams = await searchParams
  const categoryId = typeof rawParams.categoryId === 'string' && rawParams.categoryId ? rawParams.categoryId : undefined
  const query = parseListQuery(rawParams)
  // Courses read naturally A→Z; the shared list default (newest first) only applies when asked for.
  const direction = rawParams.direction === 'desc' ? 'desc' : 'asc'

  // Ask for every category at once: when they all fit on one page the tabs switch on the client, with no reload.
  const [everything, gst, categories] = await Promise.all([
    listCoursePage({ ...query, direction, search: query.search }),
    getCachedGstCalculationSettings(),
    listCourseCategories(),
  ])
  const allOnOnePage = everything.totalCount <= everything.data.length
  const result =
    allOnOnePage || !categoryId
      ? everything
      : await listCoursePage({ ...query, direction, search: query.search, categoryId })

  return (
    <CoursesManagerClient
      allOnOnePage={allOnOnePage}
      courses={result.data}
      categories={categories}
      selectedCategoryId={categoryId}
      totalCount={result.totalCount}
      search={query.search}
      page={query.page}
      pageSize={query.pageSize}
      gstRate={gst?.enabled ? gst.rate : 0}
      canCreate={can(profile.role, 'courses', 'create')}
      canUpdate={can(profile.role, 'courses', 'update')}
      canDelete={can(profile.role, 'courses', 'delete')}
      canManageCategories={can(profile.role, 'courses', 'manage')}
      sort={query.sort || 'name'}
      direction={direction}
    />
  )
}
