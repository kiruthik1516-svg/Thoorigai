import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { requirePermission } from '@/lib/auth/current-profile'
import { listStudentPage } from '@/modules/students/service'
import { listCourseCategories, listCourseOptions } from '@/modules/courses/service'
import { parseListQuery } from '@/modules/shared/list-query'
import { StudentsView } from '@/modules/students/components/StudentsView'
import { can } from '@/lib/auth/permissions'
import { indiaToday } from '@/lib/dates'
import type { StudentBatchFilter } from '@/lib/server-data'
import { DEFAULT_BATCH_FILTER, STUDENTS_VIEW_COOKIE, parseStudentsView } from '@/modules/students/preferences'

export const dynamic = 'force-dynamic'

const BATCH_FILTERS: StudentBatchFilter[] = ['current', 'running', 'upcoming', 'ended', 'all']

/** The students list shows 15 to a page unless the URL asks for another length. */
const STUDENTS_PAGE_SIZE = 15

export const metadata: Metadata = { title: 'Students' }

export default async function StudentsPage({ searchParams }: PageProps<'/students'>) {
  const sp = await searchParams
  const query = parseListQuery(sp, STUDENTS_PAGE_SIZE)
  const categoryId = typeof sp.categoryId === 'string' && sp.categoryId ? sp.categoryId : undefined
  const course = typeof sp.course === 'string' && sp.course ? sp.course : undefined
  const payment = sp.payment === 'paid' || sp.payment === 'due' ? sp.payment : undefined
  const certificate =
    sp.certificate === 'eligible' || sp.certificate === 'certified' || sp.certificate === 'not-eligible'
      ? sp.certificate
      : undefined

  // The list opens on running batches; a search looks at everyone so an old student can still be found.
  const asked = BATCH_FILTERS.find((value) => value === sp.batch)
  const batch = asked ?? (query.search ? 'all' : DEFAULT_BATCH_FILTER)
  const initialView = parseStudentsView((await cookies()).get(STUDENTS_VIEW_COOKIE)?.value)
  const today = indiaToday()

  const [profile, result, categories, courses] = await Promise.all([
    requirePermission('students', 'read'),
    listStudentPage({
      ...query,
      search: query.search,
      sort: query.sort,
      direction: query.direction,
      categoryId,
      course,
      payment,
      certificate,
      batchStatus: batch,
      today,
    }),
    listCourseCategories(),
    listCourseOptions(),
  ])

  return (
    <StudentsView
      students={result.data}
      categories={categories}
      courses={courses}
      selectedCategoryId={categoryId}
      selectedCourse={course}
      selectedPayment={payment}
      selectedCertificate={certificate}
      selectedBatch={batch}
      initialView={initialView}
      endedHidden={result.endedHidden}
      today={today}
      totalCount={result.totalCount}
      page={query.page}
      pageSize={query.pageSize}
      search={query.search}
      canCreate={can(profile.role, 'students', 'create')}
      role={profile.role}
    />
  )
}
