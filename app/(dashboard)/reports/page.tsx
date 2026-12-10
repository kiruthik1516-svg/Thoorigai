import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { indiaMonthToDate } from '@/lib/dates'
import { getAllStudents, getAllPayments, getStaffAcademicReportData } from '@/modules/reports/service'
import { StaffReportsClient } from '@/modules/reports/components/StaffReportsView'
import { AdminReportsClient } from '@/modules/reports/components/AdminReportsClient'
import { getCachedCourseOptions, listCourseCategories } from '@/modules/courses/service'

export const metadata: Metadata = { title: 'Reports' }

export default async function ReportsPage() {
  const profile = await requirePermission('reports', 'read')

  // Academic data is loaded for the default window (this month on the India calendar); the page
  // fetches other windows from /api/reports/academic when the dates change.
  const initialRange = indiaMonthToDate()
  const academicRange = { startDate: initialRange.start, endDate: initialRange.end }

  // If staff, serve academic performance and attendance analytics (no financial data fetched or leaked)
  if (profile.role === 'staff') {
    const [students, academicData, courseOptions] = await Promise.all([
      getAllStudents(),
      getStaffAcademicReportData(academicRange),
      getCachedCourseOptions().catch(() => []),
    ])

    return (
      <StaffReportsClient
        students={students}
        academicData={academicData}
        initialRange={initialRange}
        courses={courseOptions}
      />
    )
  }

  // Admin Executive Reports: Fetch both financial and academic data for toggle switching
  const [students, payments, academicData, categories, courseOptions] = await Promise.all([
    getAllStudents(),
    getAllPayments(),
    getStaffAcademicReportData(academicRange),
    listCourseCategories().catch(() => []),
    getCachedCourseOptions().catch(() => []),
  ])

  return (
    <AdminReportsClient
      students={students}
      payments={payments}
      academicData={academicData}
      initialRange={initialRange}
      categories={categories}
      courses={courseOptions}
    />
  )
}
