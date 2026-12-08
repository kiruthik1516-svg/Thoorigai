import { requirePermission } from '@/lib/auth/current-profile'
import { listStudentPage } from '@/modules/students/service'
import { listCourseCategories, listCourseOptions } from '@/modules/courses/service'
import { parseListQuery } from '@/modules/shared/list-query'
import { StudentsView } from '@/modules/students/components/StudentsView'
import { can } from '@/lib/auth/permissions'
import { indiaToday } from '@/lib/dates'

export const dynamic = 'force-dynamic'

/** The students list shows 15 to a page unless the URL asks for another length. */
const STUDENTS_PAGE_SIZE = 15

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
      today={indiaToday()}
      totalCount={result.totalCount}
      page={query.page}
      pageSize={query.pageSize}
      search={query.search}
      canCreate={can(profile.role, 'students', 'create')}
      role={profile.role}
    />
  )
}
