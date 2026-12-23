import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePermission } from '@/lib/auth/current-profile'
import { getStudentDetail, getStudentAcademicHistory } from '@/modules/students/service'
import { getCachedGstCalculationSettings } from '@/modules/gst/service'
import { StudentDetailClient } from '@/modules/students/components/StudentDetailClient'
import { can } from '@/lib/auth/permissions'
import { getCachedCourseOptions } from '@/modules/courses/service'
import { getClassClosures } from '@/modules/calendar/service'
import { closureDates, closureWindow } from '@/modules/calendar/closures'
import { indiaToday } from '@/lib/dates'

export const metadata: Metadata = { title: 'Student record' }

export default async function StudentPage({ params }: PageProps<'/students/[registerId]'>) {
  const profile = await requirePermission('students', 'read')
  const { registerId: rawId } = await params
  const registerId = Number(rawId)
  if (!Number.isSafeInteger(registerId) || registerId <= 0) notFound()

  const isStaff = !can(profile.role, 'payments', 'read')

  const closureRange = closureWindow(indiaToday())
  const [result, gst, courses, academicHistory, closures] = await Promise.all([
    getStudentDetail(registerId),
    getCachedGstCalculationSettings(),
    getCachedCourseOptions(),
    getStudentAcademicHistory(registerId),
    // The days classes were closed: the log sheet marks them and the edit form works out the end date with them.
    // Without them the page still works; a closed day just is not marked.
    getClassClosures(closureRange.from, closureRange.to).catch(() => []),
  ])
  if (!result) notFound()

  return (
    <StudentDetailClient
      student={result.student}
      payments={isStaff ? [] : result.payments}
      courses={courses}
      gstRate={gst?.enabled ? gst.rate : 0}
      canRecordPayment={can(profile.role, 'payments', 'create')}
      role={profile.role}
      attendance={academicHistory.attendance}
      assessments={academicHistory.assessments}
      certificateVerificationCode={result.certificateVerificationCode}
      hasCertificate={result.hasCertificate}
      courseCertificateId={result.courseCertificateId}
      closedDays={closureDates(closures)}
    />
  )
}
