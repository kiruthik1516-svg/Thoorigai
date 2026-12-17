'use client'

import { useRouter } from 'next/navigation'
import type { Course, CourseCategory } from '@/lib/types'
import { CoursesManager } from '@/modules/courses/components/CoursesManager'
import { apiErrorMessage } from '@/lib/api/error-message'

async function apiError(response: Response) {
  if (response.ok) return
  const result = await response.json()
  throw new Error(apiErrorMessage(result, 'Course change failed.'))
}

export function CoursesManagerClient({
  allOnOnePage = false,
  courses,
  categories = [],
  selectedCategoryId,
  gstRate,
  search,
  page,
  pageSize,
  totalCount,
  canCreate,
  canUpdate,
  canDelete,
  canManageCategories = false,
  sort,
  direction,
}: {
  /** Every category is in `courses`, so the tabs can filter here without asking the server. */
  allOnOnePage?: boolean
  courses: Course[]
  categories?: CourseCategory[]
  selectedCategoryId?: string
  gstRate: number
  search: string
  page: number
  pageSize: number
  totalCount: number
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  canManageCategories?: boolean
  sort: string
  direction: 'asc' | 'desc'
}) {
  const router = useRouter()
  return (
    <CoursesManager
      allOnOnePage={allOnOnePage}
      courses={courses}
      categories={categories}
      selectedCategoryId={selectedCategoryId}
      gstRate={gstRate}
      search={search}
      page={page}
      pageSize={pageSize}
      totalCount={totalCount}
      canCreate={canCreate}
      canUpdate={canUpdate}
      canDelete={canDelete}
      canManageCategories={canManageCategories}
      sort={sort}
      direction={direction}
      onSaveCourse={async (course) => {
        // F-15: edits use PATCH; POST only ever creates a new course.
        const response = await fetch('/api/courses', {
          method: course.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(course),
        })
        await apiError(response)
        router.refresh()
      }}
      onDeleteCourse={async (id) => {
        const response = await fetch(`/api/courses?id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        })
        await apiError(response)
        router.refresh()
      }}
    />
  )
}
