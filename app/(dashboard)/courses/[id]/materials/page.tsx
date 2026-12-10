import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/current-profile'
import { pagePagination } from '@/lib/pagination'
import { listCourseMaterials } from '@/modules/materials/service'
import { CourseMaterials } from '@/modules/materials/components/CourseMaterials'
import { can } from '@/lib/auth/permissions'

export const metadata: Metadata = { title: 'Course materials' }

export default async function CourseMaterialsPage({ params, searchParams }: PageProps<'/courses/[id]/materials'>) {
  const profile = await requirePermission('materials', 'read')
  const [{ id }, search] = await Promise.all([params, searchParams])
  const pageSize = Number(search.pageSize ?? 25)
  const pagination = pagePagination(Number(search.page ?? 1), pageSize)
  const result = await listCourseMaterials(id, pagination.page, pagination.pageSize)
  const current = pagination.page
  const totalPages = Math.max(1, Math.ceil(result.totalCount / pagination.pageSize))
  return (
    <>
      <CourseMaterials
        courseId={id}
        courseName={result.courseName}
        initialMaterials={result.data}
        serverLoaded
        canUpload={can(profile.role, 'materials', 'create')}
      />
      {totalPages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-xs text-[var(--mute)]">
          <Link
            href={`/courses/${id}/materials?page=${Math.max(1, current - 1)}&pageSize=${pagination.pageSize}`}
            aria-disabled={current <= 1}
            className={`pager-link ${current <= 1 ? 'pointer-events-none opacity-40' : ''}`}
          >
            Previous
          </Link>
          <span>
            Page {current} of {totalPages}
          </span>
          <Link
            aria-disabled={current >= totalPages}
            className={`pager-link ${current >= totalPages ? 'pointer-events-none opacity-40' : ''}`}
            href={`/courses/${id}/materials?page=${current + 1}&pageSize=${pagination.pageSize}`}
          >
            Next
          </Link>
        </nav>
      )}
    </>
  )
}
