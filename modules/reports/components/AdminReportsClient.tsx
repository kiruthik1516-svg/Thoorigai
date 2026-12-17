'use client'

import { useState, useEffect, useMemo } from 'react'
import { CircleDollarSign, GraduationCap } from 'lucide-react'
import { SlidingTabList, tabState } from '@/components/shared/SlidingTabList'
import type { Student, Payment, Course, CourseCategory } from '@/lib/types'
import type { AcademicReportData } from '@/modules/reports/service'
import { ReportsView } from '@/modules/reports/components/ReportsView'
import { StaffReportsView } from '@/modules/reports/components/StaffReportsView'
import { presetRange, useReportDateRange, type ReportDateRange } from '@/modules/reports/components/report/dateRange'
import { useAcademicReportData } from '@/modules/reports/components/report/useAcademicReportData'
import {
  atRiskStudents,
  filterAssessments,
  filterAttendance,
} from '@/modules/reports/components/report/academicMetrics'

interface AdminReportsClientProps {
  students: Student[]
  payments: Payment[]
  /** Academic data the server loaded for `initialRange`. */
  academicData: AcademicReportData
  /** The window the server loaded; defaults to the current month. */
  initialRange?: ReportDateRange
  categories?: CourseCategory[]
  courses?: Course[]
}

export function AdminReportsClient({
  students,
  payments,
  academicData: initialAcademicData,
  initialRange,
  categories = [],
  courses = [],
}: AdminReportsClientProps) {
  const [activeView, setActiveView] = useState<'financial' | 'staff'>('financial')
  // One range for both sections, so switching tabs keeps the selected dates.
  const [startRange] = useState(() => initialRange ?? presetRange('month'))
  const { range, setRange } = useReportDateRange(startRange)
  // Payments are loaded in full (balances need every payment); academic data is loaded per window.
  const academic = useAcademicReportData(initialAcademicData, startRange, range)
  const academicData = academic.data

  useEffect(() => {
    try {
      const saved = localStorage.getItem('admin_reports_active_view')
      if (saved === 'financial' || saved === 'staff') {
        setActiveView(saved)
      }
    } catch {
      // Storage access blocked or unavailable
    }
  }, [])

  const handleViewChange = (view: 'financial' | 'staff') => {
    setActiveView(view)
    try {
      localStorage.setItem('admin_reports_active_view', view)
    } catch {
      // Storage access blocked or unavailable
    }
  }

  // The At Risk tab's own count for the selected period, across all courses.
  const lowAttendanceCount = useMemo(() => {
    const period = { start: range.start, end: range.end, courseId: 'all' }
    return atRiskStudents(
      filterAttendance(academicData?.attendanceRecords ?? [], period),
      filterAssessments(academicData?.assessmentRecords ?? [], period),
      academicData?.resultRecords ?? [],
    ).length
  }, [academicData, range.start, range.end])

  return (
    <div className="space-y-6">
      {/* Title first, then the two report tabs. */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)]">Reports</h1>
        <p className="text-xs text-[var(--mute)] mt-1">Fees, enrolment, attendance and results across the academy.</p>
      </div>

      {/* Admin View Switcher Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-2 rounded-full bg-[var(--panel)] border border-[var(--border)] shadow-2xs">
        <SlidingTabList
          value={activeView}
          aria-label="Reports view toggle"
          className="inline-flex items-center p-1 rounded-full bg-[var(--card)] border border-[var(--border)] shadow-2xs"
        >
          {(pill) => (
            <>
              <button
                type="button"
                role="tab"
                id="admin-reports-toggle-financial"
                aria-selected={activeView === 'financial'}
                aria-controls="admin-reports-financial-panel"
                onClick={() => handleViewChange('financial')}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${tabState(activeView === 'financial', pill).className}`}
                style={tabState(activeView === 'financial', pill).style}
              >
                <CircleDollarSign size={14} />
                <span>Fees and enrolment</span>
              </button>

              <button
                type="button"
                role="tab"
                id="admin-reports-toggle-staff"
                aria-selected={activeView === 'staff'}
                aria-controls="admin-reports-staff-panel"
                onClick={() => handleViewChange('staff')}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${tabState(activeView === 'staff', pill).className}`}
                style={tabState(activeView === 'staff', pill).style}
              >
                <GraduationCap size={14} />
                <span>Attendance and results</span>
                {lowAttendanceCount > 0 && (
                  <span
                    className="ml-0.5 text-[11px] font-bold"
                    style={{ color: activeView === 'staff' ? '#fff' : 'var(--g1)' }}
                  >
                    {lowAttendanceCount}
                  </span>
                )}
              </button>
            </>
          )}
        </SlidingTabList>
      </div>

      {/* Active Panel View */}
      {activeView === 'financial' ? (
        <div id="admin-reports-financial-panel" role="tabpanel" aria-labelledby="admin-reports-toggle-financial">
          <ReportsView
            students={students}
            payments={payments}
            categories={categories}
            courses={courses}
            dateRange={range}
            onDateRangeChange={setRange}
            embedded
          />
        </div>
      ) : (
        <div id="admin-reports-staff-panel" role="tabpanel" aria-labelledby="admin-reports-toggle-staff">
          <StaffReportsView
            students={students}
            academicData={academicData}
            loading={academic.loading}
            error={academic.error}
            categories={categories}
            courses={courses}
            dateRange={range}
            onDateRangeChange={setRange}
            embedded
          />
        </div>
      )}
    </div>
  )
}
