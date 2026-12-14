'use client'

import { useState, useTransition, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  Search,
  Download,
  Filter,
  BarChart3,
  CalendarDays,
  FileText,
  AlertTriangle,
  GraduationCap,
  Users,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  UserCheck,
  Building,
  CalendarCheck,
  Pin,
  PinOff,
} from 'lucide-react'
import { CategoryBadge } from '@/components/CategoryBadge'
import { CourseViewToggle } from '@/components/shared/CourseViewToggle'
import { PinCoursesHint } from '@/components/shared/PinCoursesHint'
import type { CourseView } from '@/lib/course-view'
import { AttendanceMarking, type NotStartedStudent, type RosterStudent } from './AttendanceMarking'
import { KpiCard } from '@/components/ui/KpiCard'
import type { CourseCategory } from '@/lib/types'
import { csvCell } from '@/lib/csv'
import { indiaToday } from '@/lib/dates'
import { apiErrorMessage } from '@/lib/api/error-message'
import { formatIndiaDate } from '@/lib/dates'

export interface CourseOption {
  id: string
  name: string
  categoryId?: string | null
  categoryName?: string | null
  duration?: string | null
}

export interface CourseSummaryRow {
  course_id: string
  course_name: string
  students: number
  sessions: number
  present_sessions: number
  attendance_percent: number
}

export interface StudentSummaryRow {
  course_id: string
  course_name: string
  register_id: number
  student_name: string
  sessions: number
  present_sessions: number
  attendance_percent: number
}

interface AttendanceClientViewProps {
  courses: CourseOption[]
  categories: CourseCategory[]
  selectedCourseId?: string
  selectedDate: string
  roster: RosterStudent[]
  /** Students whose batch starts after the session date. */
  notStarted?: NotStartedStudent[]
  /** Students left out because their batch has ended. */
  endedHidden?: number
  /** Students left out because they do not attend on the session's weekday. */
  offDayHidden?: number
  /** The session's weekday ("Saturday"), for the wording about students who do not attend on it. */
  offDayName?: string
  /** Whether the hidden students (ended or not in class that day) are listed. */
  showEnded?: boolean
  courseReports: CourseSummaryRow[]
  studentReports: StudentSummaryRow[]
  courseCategoryMap: Record<string, string | null | undefined>
  /** Courses the signed-in person is assigned to teach. */
  assignedCourseIds?: string[]
  /** Courses the signed-in person pinned for quick marking. */
  pinnedCourseIds?: string[]
  /** Staff: their own courses, listed first in the course list. */
  myCourseIds?: string[]
  /** Which courses the summaries cover; null when there is nothing to switch between. */
  courseSwitch?: { view: CourseView; hasCourses: boolean } | null
  recordsSection: React.ReactNode
  /** Whose records the Records tab lists; null when the person cannot switch (they see their own). */
  recordsScope?: 'mine' | 'all' | null
}

export function AttendanceClientView({
  courses,
  categories,
  selectedCourseId,
  selectedDate,
  roster,
  notStarted,
  endedHidden = 0,
  offDayHidden = 0,
  offDayName,
  showEnded = false,
  courseReports,
  studentReports,
  courseCategoryMap,
  assignedCourseIds = [],
  pinnedCourseIds = [],
  myCourseIds = [],
  courseSwitch = null,
  recordsSection,
  recordsScope = null,
}: AttendanceClientViewProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  // Active view tab state (persisted or from query)
  const defaultTab =
    searchParams.get('tab') === 'analytics'
      ? 'analytics'
      : searchParams.get('tab') === 'records'
        ? 'records'
        : 'marking'
  const [activeTab, setActiveTab] = useState<'marking' | 'analytics' | 'records'>(defaultTab)

  const [dateInput, setDateInput] = useState(selectedDate)
  const [courseInput, setCourseInput] = useState(selectedCourseId || '')
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)

  // Quick select lists the assigned courses and the pinned ones, pinned first.
  const quickCourses = useMemo(() => {
    const assigned = new Set(assignedCourseIds)
    const pinned = new Set(pinnedCourseIds)
    return courses
      .filter((c) => assigned.has(c.id) || pinned.has(c.id))
      .map((c) => ({ ...c, pinned: pinned.has(c.id), assigned: assigned.has(c.id) }))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name))
  }, [courses, assignedCourseIds, pinnedCourseIds])
  // The pin button acts on the course shown in the picker.
  const pickedCourse = courses.find((c) => c.id === courseInput)
  const courseIsPinned = pinnedCourseIds.includes(courseInput)
  const pinLabel = !pickedCourse
    ? 'Choose a course to pin it'
    : courseIsPinned
      ? `Unpin ${pickedCourse.name} from quick access`
      : `Pin ${pickedCourse.name} to quick access`
  const myOptions = courses.filter((c) => myCourseIds.includes(c.id))
  const otherOptions = courses.filter((c) => !myCourseIds.includes(c.id))
  const mine = courseSwitch?.view === 'mine'

  const changeCourseView = (view: CourseView) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('courses', view)
    params.set('tab', activeTab)
    startTransition(() => {
      router.push(`/attendance?${params.toString()}`)
    })
  }

  const setPinned = async (courseId: string, pin: boolean) => {
    setPinBusy(true)
    setPinError(null)
    try {
      const response = await fetch(
        pin ? '/api/attendance/pins' : `/api/attendance/pins?courseId=${encodeURIComponent(courseId)}`,
        {
          method: pin ? 'POST' : 'DELETE',
          ...(pin ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId }) } : {}),
        },
      )
      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(apiErrorMessage(payload, 'Could not update your pinned courses.'))
      }
      router.refresh()
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not update your pinned courses.')
    } finally {
      setPinBusy(false)
    }
  }

  // Top KPIs computation
  const kpiData = useMemo(() => {
    let totalRecordedSessions = 0
    let totalPresentSessions = 0
    let totalStudents = 0
    let atRiskCoursesCount = 0

    for (const c of courseReports) {
      totalRecordedSessions += Number(c.sessions || 0)
      totalPresentSessions += Number(c.present_sessions || 0)
      totalStudents += Number(c.students || 0)
      if (Number(c.attendance_percent || 0) < 75) {
        atRiskCoursesCount += 1
      }
    }

    const overallPct = totalRecordedSessions > 0 ? (totalPresentSessions / totalRecordedSessions) * 100 : 0

    return {
      overallPct: Number(overallPct.toFixed(1)),
      totalStudents,
      totalSessions: totalRecordedSessions,
      atRiskCount: atRiskCoursesCount,
      activeCoursesCount: courseReports.length,
    }
  }, [courseReports])

  const selectedCourseObj = useMemo(() => {
    return courses.find((c) => c.id === (courseInput || selectedCourseId))
  }, [courses, courseInput, selectedCourseId])

  const formattedDateLabel = useMemo(() => {
    try {
      const parts = (dateInput || selectedDate).split('-').map(Number)
      if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
        return formatIndiaDate(
          `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`,
          { weekday: true },
        )
      }
    } catch {}
    return dateInput || selectedDate
  }, [dateInput, selectedDate])

  const isTodaySelected = useMemo(() => {
    const today = indiaToday()
    return (dateInput || selectedDate) === today
  }, [dateInput, selectedDate])

  // Quick date change handlers (timezone-safe)
  const handleDateShift = (deltaDays: number) => {
    try {
      const parts = (dateInput || indiaToday()).split('-').map(Number)
      const current = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays)
      const y = current.getFullYear()
      const m = String(current.getMonth() + 1).padStart(2, '0')
      const d = String(current.getDate()).padStart(2, '0')
      const nextDate = `${y}-${m}-${d}`
      setDateInput(nextDate)
      navigateWithParams(courseInput, nextDate)
    } catch {
      // Fallback
    }
  }

  const handleSetToday = () => {
    const today = indiaToday()
    setDateInput(today)
    navigateWithParams(courseInput, today)
  }

  const navigateWithParams = (cId: string, d: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (cId) params.set('courseId', cId)
    else params.delete('courseId')

    if (d) params.set('date', d)
    else params.delete('date')

    params.set('tab', activeTab)

    startTransition(() => {
      router.push(`/attendance?${params.toString()}`)
    })
  }

  const toggleEnded = () => {
    const params = new URLSearchParams(searchParams.toString())
    if (showEnded) params.delete('ended')
    else params.set('ended', '1')
    params.set('tab', activeTab)
    startTransition(() => {
      router.push(`/attendance?${params.toString()}`)
    })
  }

  const handleTabChange = (tab: 'marking' | 'analytics' | 'records') => {
    setActiveTab(tab)
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', tab)
    router.replace(`/attendance?${params.toString()}`, { scroll: false })
  }

  // Export Course Summary to CSV
  const handleExportCourseSummaryCSV = () => {
    if (!courseReports || courseReports.length === 0) return
    const headers = [
      'Course Name',
      'Category',
      'Students',
      'Recorded Sessions',
      'Present Sessions',
      'Attendance Rate (%)',
    ]
    const csvRows = [headers.join(',')]

    for (const r of courseReports) {
      const category = courseCategoryMap[r.course_id] || 'Unassigned'
      const row = [
        csvCell(r.course_name),
        csvCell(category),
        r.students,
        r.sessions,
        r.present_sessions,
        Number(r.attendance_percent).toFixed(1),
      ]
      csvRows.push(row.join(','))
    }

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `attendance-course-summary-${dateInput || 'report'}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Export Student Breakdown to CSV
  const handleExportStudentCSV = () => {
    if (!studentReports || studentReports.length === 0) return
    const headers = [
      'Register ID',
      'Student Name',
      'Course Name',
      'Total Sessions',
      'Present Sessions',
      'Attendance Rate (%)',
    ]
    const csvRows = [headers.join(',')]

    for (const s of studentReports) {
      const row = [
        s.register_id,
        csvCell(s.student_name),
        csvCell(s.course_name),
        s.sessions,
        s.present_sessions,
        Number(s.attendance_percent).toFixed(1),
      ]
      csvRows.push(row.join(','))
    }

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `student-attendance-${courseInput || 'course'}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Header & KPI Statistics Tiles */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">
            CLASSROOM SESSIONS & ROSTER
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">
            Attendance Hub
          </h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            Record student daily sessions, inspect curriculum attendance rates, and audit presence logs.
          </p>
        </div>
      </div>

      {courseSwitch &&
        (courseSwitch.hasCourses ? (
          <div>
            <CourseViewToggle value={courseSwitch.view} onChange={changeCourseView} />
          </div>
        ) : (
          <PinCoursesHint />
        ))}

      {/* On phones the summary sits below the marking panel so the roster is reachable without scrolling past it. */}
      <div className="order-last md:order-none grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          title="Overall Rate"
          value={`${kpiData.overallPct}%`}
          subtitle={mine ? 'Across your courses' : 'Across all batches and recorded sessions'}
          icon={<TrendingUp size={18} />}
          badge={{
            text: kpiData.overallPct >= 85 ? 'Healthy' : kpiData.overallPct >= 75 ? 'Fair' : 'At Risk',
            variant: kpiData.overallPct >= 85 ? 'success' : kpiData.overallPct >= 75 ? 'warning' : 'danger',
          }}
        />
        <KpiCard
          title="Batches Tracked"
          value={kpiData.activeCoursesCount}
          subtitle="Active course programs in session"
          icon={<GraduationCap size={18} />}
        />
        <KpiCard
          title="Total Sessions"
          value={kpiData.totalSessions}
          subtitle="Cumulative classroom hours marked"
          icon={<CalendarDays size={18} />}
        />
        <KpiCard
          title="At-Risk Batches"
          value={kpiData.atRiskCount}
          subtitle="Programs needing faculty attention"
          icon={<AlertTriangle size={18} />}
          badge={{
            text: kpiData.atRiskCount > 0 ? '<75% Attendance' : 'Optimal',
            variant: kpiData.atRiskCount > 0 ? 'danger' : 'success',
          }}
        />
      </div>

      {/* 2. Accessible Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-2 rounded-[22px] bg-[var(--card)] border border-[var(--border)] shadow-[var(--shadow-card)]">
        <div
          role="tablist"
          aria-label="Attendance views"
          className="flex flex-wrap max-w-full items-center p-1 rounded-[22px] sm:rounded-full bg-[var(--panel)]"
        >
          <button
            type="button"
            role="tab"
            id="tab-marking"
            aria-selected={activeTab === 'marking'}
            aria-controls="panel-marking"
            onClick={() => handleTabChange('marking')}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 min-h-11 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'marking' ? 'text-white shadow-md' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={{
              background: activeTab === 'marking' ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent',
            }}
          >
            <UserCheck size={14} className="hidden sm:block" aria-hidden="true" />
            <span className="sm:hidden">Marking</span>
            <span className="hidden sm:inline">Daily Marking</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-analytics"
            aria-selected={activeTab === 'analytics'}
            aria-controls="panel-analytics"
            onClick={() => handleTabChange('analytics')}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 min-h-11 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'analytics' ? 'text-white shadow-md' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={{
              background: activeTab === 'analytics' ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent',
            }}
          >
            <BarChart3 size={14} className="hidden sm:block" aria-hidden="true" />
            {/* Phones get short names and no icons, so all three tabs fit without a hidden scroll. */}
            <span className="sm:hidden">Analytics</span>
            <span className="hidden sm:inline">Course & Student Analytics</span>
            {kpiData.atRiskCount > 0 && (
              <span
                className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
                style={{
                  background: activeTab === 'analytics' ? 'rgba(255,255,255,0.25)' : 'var(--danger-bg)',
                  color: activeTab === 'analytics' ? '#fff' : '#b53c37',
                }}
              >
                {kpiData.atRiskCount}
                <span className="sr-only sm:not-sr-only"> at risk</span>
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            id="tab-records"
            aria-selected={activeTab === 'records'}
            aria-controls="panel-records"
            onClick={() => handleTabChange('records')}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 min-h-11 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'records' ? 'text-white shadow-md' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={{
              background: activeTab === 'records' ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent',
            }}
          >
            <FileText size={14} className="hidden sm:block" aria-hidden="true" />
            <span className="sm:hidden">Records</span>
            <span className="hidden sm:inline">Records & Audit Log</span>
          </button>
        </div>
      </div>

      {/* 3. Tab Panels */}

      {/* Panel 1: Daily Marking View */}
      {activeTab === 'marking' && (
        <div id="panel-marking" role="tabpanel" aria-labelledby="tab-marking" className="space-y-6">
          <section className="panel p-5 sm:p-7 shadow-xs border border-slate-200/90 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[var(--g4)] border border-[var(--g4)] text-[var(--g1)] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                  <CalendarCheck size={22} className="text-[var(--g1)]" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Mark attendance</h2>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--g4)] text-[var(--g1b)] border border-[var(--g5)]">
                      Live Roster
                    </span>
                    {isTodaySelected && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--g4)] text-[var(--g1b)] border border-[var(--g5)]">
                        Today&apos;s Session
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500 mt-1">
                    Choose a course curriculum batch and session date to load the live student roster.
                  </p>
                </div>
              </div>

              {/* Quick Date Switcher Controls */}
              <div className="flex items-center gap-1.5 bg-slate-50/90 p-1.5 rounded-xl border border-slate-200/80 text-xs shadow-2xs shrink-0 self-start md:self-auto">
                <button
                  type="button"
                  onClick={() => handleDateShift(-1)}
                  className="px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all flex items-center gap-1 cursor-pointer font-medium"
                  title="Previous Day"
                >
                  <ChevronLeft size={15} />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={handleSetToday}
                  className={`px-3 py-1.5 rounded-lg font-semibold shadow-2xs border transition-all cursor-pointer ${
                    isTodaySelected
                      ? 'bg-[var(--g1)] text-white border-[var(--g1)] shadow-xs'
                      : 'bg-white text-[var(--g1b)] border-slate-200/90 hover:bg-[var(--g4)]'
                  }`}
                  title="Jump to Today"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleDateShift(1)}
                  className="px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all flex items-center gap-1 cursor-pointer font-medium"
                  title="Next Day"
                >
                  <span>Next</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            {/* One click to a pinned or assigned course while another one is open. */}
            {selectedCourseId && quickCourses.length > 0 && (
              <nav aria-label="Quick access courses" className="flex flex-wrap items-center gap-2">
                <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Pin size={14} aria-hidden="true" />
                  Quick access
                </span>
                {quickCourses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-current={c.id === selectedCourseId ? 'true' : undefined}
                    onClick={() => {
                      setCourseInput(c.id)
                      navigateWithParams(c.id, dateInput)
                    }}
                    className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold cursor-pointer ${
                      c.id === selectedCourseId
                        ? 'border-[var(--g1)] bg-[var(--g4)] text-[var(--g1b)]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </nav>
            )}

            {/* Selection Form */}
            <form
              action="/attendance"
              onSubmit={(e) => {
                e.preventDefault()
                navigateWithParams(courseInput, dateInput)
              }}
              className="p-5 rounded-2xl bg-gradient-to-b from-slate-50/80 via-slate-50/50 to-white border border-slate-200/80 shadow-2xs grid grid-cols-1 md:grid-cols-[1.6fr_1.2fr_auto] gap-4 items-end"
            >
              <div className="grid gap-2 text-sm font-semibold text-slate-800">
                <label htmlFor="attendance-course" className="flex items-center gap-2">
                  <GraduationCap size={16} className="text-[var(--g1)]" />
                  Course Curriculum
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="attendance-course"
                    name="courseId"
                    required
                    value={courseInput}
                    onChange={(e) => {
                      setCourseInput(e.target.value)
                      if (e.target.value) {
                        navigateWithParams(e.target.value, dateInput)
                      }
                    }}
                    className="w-full min-w-0 flex-1 min-h-12 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium shadow-2xs hover:border-slate-400 focus:outline-hidden focus:border-[var(--g1)] focus:ring-3 focus:ring-[var(--g4)] transition-all cursor-pointer"
                  >
                    <option value="">Choose a course batch...</option>
                    {myOptions.length > 0 && (
                      <optgroup label="My courses">
                        {myOptions.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {categories.map((cat) => {
                      const catCourses = otherOptions.filter((c) => c.categoryId === cat.id)
                      if (!catCourses.length) return null
                      return (
                        <optgroup key={cat.id} label={`${cat.name} (${cat.duration})`}>
                          {catCourses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </optgroup>
                      )
                    })}
                    {otherOptions.some((c) => !c.categoryId) && (
                      <optgroup label="Other / Uncategorized">
                        {otherOptions
                          .filter((c) => !c.categoryId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={!pickedCourse || pinBusy}
                    onClick={() => void setPinned(courseInput, !courseIsPinned)}
                    aria-label={pinLabel}
                    aria-pressed={courseIsPinned}
                    title={pinLabel}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border shadow-2xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                      courseIsPinned
                        ? 'border-[var(--g1)] bg-[var(--g1)] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <Pin size={18} aria-hidden="true" fill={courseIsPinned ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              <label className="grid gap-2 text-sm font-semibold text-slate-800">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <CalendarDays size={16} className="text-[var(--g1)]" />
                    Session Date
                  </span>
                  <span className="text-xs font-medium text-[var(--g1b)] bg-[var(--g4)] px-2 py-0.5 rounded-md border border-[var(--g4)]">
                    {formattedDateLabel}
                  </span>
                </div>
                <input
                  name="date"
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => {
                    setDateInput(e.target.value)
                    if (courseInput && e.target.value) {
                      navigateWithParams(courseInput, e.target.value)
                    }
                  }}
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium shadow-2xs hover:border-slate-400 focus:outline-hidden focus:border-[var(--g1)] focus:ring-3 focus:ring-[var(--g4)] transition-all cursor-pointer"
                />
              </label>

              <button
                type="submit"
                disabled={isPending}
                className="btn-primary min-h-12 px-6 rounded-xl text-sm font-semibold shadow-sm hover:shadow transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isPending ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Loading…</span>
                  </>
                ) : (
                  <>
                    <Users size={16} />
                    <span>Load roster</span>
                  </>
                )}
              </button>
              {pinError && selectedCourseId && (
                <p role="alert" className="text-xs font-semibold text-rose-700 md:col-span-3">
                  {pinError}
                </p>
              )}
            </form>

            {/* Attendance Marking Table */}
            {selectedCourseId && selectedDate ? (
              <AttendanceMarking
                key={`${selectedCourseId}|${selectedDate}|${showEnded}`}
                endedHidden={endedHidden}
                offDayHidden={offDayHidden}
                offDayName={offDayName}
                showEnded={showEnded}
                onToggleEnded={toggleEnded}
                courseId={selectedCourseId}
                sessionDate={selectedDate}
                roster={roster}
                notStarted={notStarted}
                courseName={selectedCourseObj?.name}
                categoryName={selectedCourseObj?.categoryName || courseCategoryMap[selectedCourseId]}
                duration={selectedCourseObj?.duration}
              />
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-slate-200/90 p-8 sm:p-12 text-center bg-slate-50/50 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[var(--g4)] border border-[var(--g4)] text-[var(--g1)] flex items-center justify-center mx-auto shadow-2xs">
                  <Users size={28} />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-base sm:text-lg font-bold text-slate-800">
                    Select a course to view and mark attendance
                  </h3>
                  <p className="text-sm text-slate-500">
                    Pick a course batch from the dropdown above or quick-select an active curriculum below.
                  </p>
                </div>

                <div className="pt-6 border-t border-slate-200/70 text-left max-w-3xl mx-auto">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Pin size={14} className="text-[var(--g1)]" />
                    Quick access
                  </p>
                  {pinError && (
                    <p role="alert" className="mb-3 text-xs font-semibold text-rose-700">
                      {pinError}
                    </p>
                  )}
                  {quickCourses.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {quickCourses.map((c) => (
                        <div
                          key={c.id}
                          className="relative rounded-xl border border-slate-200 bg-white hover:border-[var(--g5)] hover:bg-[var(--g4)] hover:shadow-xs transition-all"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setCourseInput(c.id)
                              navigateWithParams(c.id, dateInput)
                            }}
                            className="group flex w-full flex-col justify-between gap-2 p-3.5 text-left cursor-pointer"
                          >
                            <div className="pr-8">
                              <span className="text-xs font-semibold text-[var(--g1b)] bg-[var(--g4)] px-2 py-0.5 rounded-md inline-block mb-1.5">
                                {c.categoryName || 'Course'}
                              </span>
                              <h4 className="text-sm font-bold text-slate-900 group-hover:text-[var(--g1)] line-clamp-1">
                                {c.name}
                              </h4>
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 w-full">
                              <span>
                                {c.pinned ? 'Pinned' : 'Assigned'}
                                {c.duration && c.duration !== 'null' ? ` · ${c.duration}` : ''}
                              </span>
                              <span className="font-semibold text-[var(--g1)] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5">
                                Select &rarr;
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={pinBusy}
                            onClick={() => void setPinned(c.id, !c.pinned)}
                            aria-label={c.pinned ? `Unpin ${c.name}` : `Pin ${c.name}`}
                            aria-pressed={c.pinned}
                            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[var(--g1b)] disabled:opacity-60 cursor-pointer"
                          >
                            {c.pinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">
                      You have no assigned or pinned courses yet. Choose a course above, then press the pin button
                      beside it.
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Panel 2: Course & Student Analytics */}
      {activeTab === 'analytics' && (
        <div id="panel-analytics" role="tabpanel" aria-labelledby="tab-analytics" className="space-y-6">
          {/* Course Summary Table */}
          <section className="panel shadow-xs border border-slate-200/90 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
              <div>
                <h2 className="text-base font-bold text-slate-900">Attendance by Course</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Percentage of attended sessions across active curricula, with risk alerts for rates below 75%.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCourseSummaryCSV}
                disabled={!courseReports || courseReports.length === 0}
                className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs self-start sm:self-auto"
                title="Export course summary to CSV"
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="data-wrap stack-table pin-col-1" role="region" aria-label="Attendance table" tabIndex={0}>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold uppercase text-slate-900 tracking-wider">
                    <th className="py-3 px-4">Course Curriculum</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center">Students</th>
                    <th className="py-3 px-4 text-center">Sessions Held</th>
                    <th className="py-3 px-4 text-center">Present</th>
                    <th className="py-3 px-4 min-w-[180px]">Attendance Rate</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(courseReports ?? []).map((row) => {
                    const categoryName = courseCategoryMap[row.course_id]
                    const pct = Number(row.attendance_percent || 0)
                    const isHealthy = pct >= 85
                    const isFair = pct >= 75 && pct < 85
                    const isAtRisk = pct < 75

                    return (
                      <tr key={row.course_id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{row.course_name}</td>
                        <td className="py-3.5 px-4">
                          {categoryName ? (
                            <CategoryBadge categoryName={categoryName} />
                          ) : (
                            <span className="text-xs text-slate-500 italic">Standard</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-slate-700">{row.students}</td>
                        <td className="py-3.5 px-4 text-center text-slate-600">{row.sessions}</td>
                        <td className="py-3.5 px-4 text-center font-medium text-emerald-700">{row.present_sessions}</td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span
                                className={`font-bold ${
                                  isHealthy ? 'text-emerald-700' : isFair ? 'text-amber-700' : 'text-rose-700'
                                }`}
                              >
                                {pct.toFixed(1)}%
                              </span>
                              {isAtRisk && (
                                <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded-full border border-rose-200">
                                  At Risk
                                </span>
                              )}
                            </div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isHealthy ? 'bg-emerald-500' : isFair ? 'bg-amber-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setCourseInput(row.course_id)
                              navigateWithParams(row.course_id, dateInput)
                            }}
                            className="text-xs font-semibold text-[var(--g1)] hover:text-[var(--g1b)] hover:underline cursor-pointer"
                          >
                            Inspect Roster
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {courseReports?.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        {mine
                          ? 'No attendance has been marked for your courses yet.'
                          : 'No course attendance records have been registered yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Student Breakdown Section */}
          {selectedCourseId && (
            <section className="panel shadow-xs border border-slate-200/90 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Student Attendance Breakdown</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Individual attendance logs for students enrolled in the selected course.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportStudentCSV}
                  disabled={!studentReports || studentReports.length === 0}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs self-start sm:self-auto"
                  title="Export student breakdown to CSV"
                >
                  <Download size={13} />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="data-wrap stack-table pin-col-2" role="region" aria-label="Attendance table" tabIndex={0}>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold uppercase text-slate-900 tracking-wider">
                      <th className="py-3 px-4">Register ID</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4 text-center">Sessions Held</th>
                      <th className="py-3 px-4 text-center">Present</th>
                      <th className="py-3 px-4 min-w-[160px]">Attendance Rate</th>
                      <th className="py-3 px-4 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {(studentReports ?? []).map((row) => {
                      const pct = Number(row.attendance_percent || 0)
                      const isHealthy = pct >= 85
                      const isFair = pct >= 75 && pct < 85
                      const isAtRisk = pct < 75

                      return (
                        <tr key={row.register_id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-slate-700">#{row.register_id}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            <Link
                              href={`/students/${row.register_id}`}
                              className="inline-flex min-h-6 items-center text-[var(--g1)] hover:text-[var(--g1b)] hover:underline"
                            >
                              {row.student_name}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-center text-slate-600">{row.sessions}</td>
                          <td className="py-3 px-4 text-center font-medium text-emerald-700">{row.present_sessions}</td>
                          <td className="py-3 px-4">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span
                                  className={`font-bold ${
                                    isHealthy ? 'text-emerald-700' : isFair ? 'text-amber-700' : 'text-rose-700'
                                  }`}
                                >
                                  {pct.toFixed(1)}%
                                </span>
                                {isAtRisk && (
                                  <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded-full border border-rose-200">
                                    Low
                                  </span>
                                )}
                              </div>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isHealthy ? 'bg-emerald-500' : isFair ? 'bg-amber-500' : 'bg-rose-500'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link
                              href={`/students/${row.register_id}`}
                              className="inline-flex min-h-6 items-center text-xs font-semibold text-slate-600 hover:text-[var(--g1)] hover:underline"
                            >
                              View &rarr;
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                    {studentReports?.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500 text-xs">
                          No student records found for this selected course.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Panel 3: Full Records & Audit Log */}
      {activeTab === 'records' && (
        <div id="panel-records" role="tabpanel" aria-labelledby="tab-records">
          {recordsScope && (
            <div
              role="group"
              aria-label="Whose records"
              className="mb-4 inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-1 text-xs font-semibold"
            >
              {(
                [
                  ['mine', 'My records'],
                  ['all', 'Everyone'],
                ] as const
              ).map(([value, label]) => (
                <Link
                  key={value}
                  href={`/attendance?tab=records${value === 'all' ? '&scope=all' : ''}`}
                  aria-current={recordsScope === value ? 'true' : undefined}
                  className={`rounded-full px-3.5 py-1.5 ${
                    recordsScope === value ? 'bg-[var(--g1)] text-white' : 'text-[var(--mute)] hover:bg-[var(--panel)]'
                  }`}
                  style={{ textDecoration: 'none' }}
                >
                  {label}
                </Link>
              ))}
            </div>
          )}
          {recordsSection}
        </div>
      )}
    </div>
  )
}
