'use client'

import { useState, useEffect, useMemo } from 'react'
import { CircleDollarSign, GraduationCap } from 'lucide-react'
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
      {/* Admin View Switcher Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-2 rounded-full bg-[var(--panel)] border border-[var(--border)] shadow-2xs">
        <div
          role="tablist"
          aria-label="Reports view toggle"
          className="inline-flex items-center p-1 rounded-full bg-[var(--card)] border border-[var(--border)] shadow-2xs"
        >
          <button
            type="button"
            role="tab"
            id="admin-reports-toggle-financial"
            aria-selected={activeView === 'financial'}
            aria-controls="admin-reports-financial-panel"
            onClick={() => handleViewChange('financial')}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeView === 'financial' ? 'text-white shadow-xs' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={activeView === 'financial' ? { background: 'linear-gradient(135deg, var(--g1), var(--g1b))' } : {}}
          >
            <CircleDollarSign size={14} />
            <span>Financial Overview</span>
          </button>

          <button
            type="button"
            role="tab"
            id="admin-reports-toggle-staff"
            aria-selected={activeView === 'staff'}
            aria-controls="admin-reports-staff-panel"
            onClick={() => handleViewChange('staff')}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeView === 'staff' ? 'text-white shadow-xs' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={activeView === 'staff' ? { background: 'linear-gradient(135deg, var(--g1), var(--g1b))' } : {}}
          >
            <GraduationCap size={14} />
            <span>Staff & Academic Data</span>
            {lowAttendanceCount > 0 && (
              <span
                className="ml-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors"
                style={{
                  background: activeView === 'staff' ? 'rgba(255,255,255,0.25)' : 'var(--g4)',
                  color: activeView === 'staff' ? '#fff' : 'var(--g1)',
                  borderColor: activeView === 'staff' ? 'rgba(255,255,255,0.3)' : 'var(--g5)',
                }}
              >
                {lowAttendanceCount}
              </span>
            )}
          </button>
        </div>

        <div className="text-xs text-[var(--mute)] px-3 flex items-center">
          <span>
            {activeView === 'financial'
              ? 'Displaying tuition velocity, collections, payment breakdown & demographics'
              : 'Displaying classroom attendance records, assessment evaluations & pass rates'}
          </span>
        </div>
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
          />
        </div>
      )}
    </div>
  )
}
