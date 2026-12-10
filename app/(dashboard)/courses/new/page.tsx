import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { NewCourseForm } from '@/modules/courses/components/NewCourseForm'

export const metadata: Metadata = { title: 'New course' }

export default async function NewCoursePage() {
  await requirePermission('courses', 'create')
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>New course</h1>
        </div>
      </div>
      <NewCourseForm />
    </>
  )
}
