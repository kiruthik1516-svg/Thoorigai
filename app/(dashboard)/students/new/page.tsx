import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { NewStudentForm } from '@/modules/students/components/NewStudentForm'
import { getCachedGstCalculationSettings } from '@/modules/gst/service'
import { getCachedCourseOptions } from '@/modules/courses/service'
import { getClassClosures } from '@/modules/calendar/service'
import { closureDates, closureWindow } from '@/modules/calendar/closures'
import { indiaToday } from '@/lib/dates'

export const metadata: Metadata = { title: 'New student' }

export default async function NewStudentPage() {
  const profile = await requirePermission('students', 'create')
  const closureRange = closureWindow(indiaToday())
  const [courses, gst, closures] = await Promise.all([
    getCachedCourseOptions(),
    getCachedGstCalculationSettings(),
    // The end date skips the days the calendar closes classes, as the database does when it saves the student.
    // Without them the form still works; the estimate just ignores holidays.
    getClassClosures(closureRange.from, closureRange.to).catch(() => []),
  ])
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{profile.role === 'staff' ? 'ACADEMY ENROLLMENT' : 'STUDENT REGISTRATION'}</p>
          <h1>New student</h1>
          <p className="subcopy">
            {profile.role === 'staff'
              ? 'Create a new learner profile and assign them to an active batch.'
              : 'Create an enrollment record.'}
          </p>
        </div>
      </div>
      <NewStudentForm
        courses={courses}
        gstRate={gst?.enabled ? gst.rate : 0}
        role={profile.role}
        closedDays={closureDates(closures)}
      />
    </>
  )
}
