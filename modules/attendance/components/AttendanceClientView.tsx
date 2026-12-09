'use client'

import { useState, useTransition, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Download, BarChart3, FileText, UserCheck, ChevronLeft, ChevronRight, Pin, PinOff, Users } from 'lucide-react'
import { CategoryBadge } from '@/components/CategoryBadge'
import { AttendanceMarking } from './AttendanceMarking'
import { AttendanceToday } from './AttendanceToday'
import { AtRiskPanel, SessionStrip, TrendBadge } from './AttendanceInsights'
import { AttendanceRegister } from './AttendanceRegister'
import type { CourseCategory } from '@/lib/types'
import { csvCell } from '@/lib/csv'
import { indiaToday, formatIndiaDate } from '@/lib/dates'
import { LOW_ATTENDANCE_PERCENT, shiftClassDay, weekdayOf } from '@/lib/attendance'
import { apiErrorMessage } from '@/lib/api/error-message'
import type { CourseProgress } from '@/modules/attendance/service'
import {
  insightKey,
  type AtRiskStudent,
  type MonthlyRegister,
  type StudentInsight,
} from '@/modules/attendance/insights'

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
  roster: { registerId: number; name: string; status: string | null }[]
  courseReports: CourseSummaryRow[]
  studentReports: StudentSummaryRow[]
  courseCategoryMap: Record<string, string | null | undefined>
  /** Courses the signed-in person is assigned to teach. */
  assignedCourseIds?: string[]
  /** Courses the signed-in person pinned for quick marking. */
  pinnedCourseIds?: string[]
  recordsSection: React.ReactNode
  /** Whose records the Records tab lists; null when the person cannot switch (they see their own). */
  recordsScope?: 'mine' | 'all' | null
  /** How far each of the person's classes is on the chosen day, by course id. */
  progress?: Record<string, CourseProgress>
  /** Students below the attendance line or on an absence streak, across every course. */
  atRisk?: AtRiskStudent[]
  /** Recent pattern per student of the selected course, by `courseId:registerId`. */
  insights?: Record<string, StudentInsight>
  /** The selected course's register for the chosen month; null until a course is chosen. */
  register?: MonthlyRegister | null
  /** False while the Analytics data has not arrived yet (it is only fetched when that tab is open). */
  insightsLoaded?: boolean
}

export function AttendanceClientView({
  courses,
  categories,
  selectedCourseId,
  selectedDate,
  roster,
  courseReports,
  studentReports,
  courseCategoryMap,
  assignedCourseIds = [],
  pinnedCourseIds = [],
  recordsSection,
  recordsScope = null,
  progress = {},
  atRisk = [],
  insights = {},
  register = null,
  insightsLoaded = true,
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
  const courseIsPinned = pinnedCourseIds.includes(courseInput)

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

  // Quick date change handlers: Prev and Next step over Sundays, and nothing past today can be marked.
  const today = indiaToday()
  const activeDate = dateInput || selectedDate
  const nextClassDay = shiftClassDay(activeDate, 1)
  const canGoNext = nextClassDay <= today
  const isFutureDate = activeDate > today
  const isSunday = weekdayOf(activeDate) === 0

  const handleDateShift = (direction: 1 | -1) => {
    const nextDate = shiftClassDay(activeDate, direction)
    if (nextDate > today) return
    setDateInput(nextDate)
    navigateWithParams(courseInput, nextDate)
  }

  const handleSetToday = () => {
    setDateInput(today)
    navigateWithParams(courseInput, today)
  }

  const navigateWithParams = (cId: string, d: string, extra: Record<string, string> = {}) => {
    const params = new URLSearchParams(searchParams.toString())
    if (cId) params.set('courseId', cId)
    else params.delete('courseId')

    if (d) params.set('date', d)
    else params.delete('date')

    params.set('tab', activeTab)
    for (const [key, value] of Object.entries(extra)) params.set(key, value)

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

  const tabs = [
    {
      id: 'marking',
      short: 'Marking',
      long: 'Daily marking',
      icon: <UserCheck size={14} className="hidden sm:block" aria-hidden="true" />,
    },
    {
      id: 'analytics',
      short: 'Analytics',
      long: 'Analytics',
      icon: <BarChart3 size={14} className="hidden sm:block" aria-hidden="true" />,
    },
    {
      id: 'records',
      short: 'Records',
      long: 'Records',
      icon: <FileText size={14} className="hidden sm:block" aria-hidden="true" />,
    },
  ] as const

  return (
    <div className="flex flex-col gap-6">
      {/* Header: the title, and the headline numbers on one quiet line */}
      <div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">Attendance</h1>
        <p className="text-sm text-[var(--mute)] mt-1">Mark each class, then see who needs a follow-up.</p>
        {courseReports.length > 0 && (
          <p className="mt-2 text-xs text-[var(--mute)]">
            <button
              type="button"
              onClick={() => handleTabChange('analytics')}
              className="cursor-pointer hover:text-[var(--text)] hover:underline underline-offset-2"
            >
              <span className="font-semibold text-[var(--text)]">{kpiData.overallPct}%</span> overall ·{' '}
              {kpiData.activeCoursesCount} {kpiData.activeCoursesCount === 1 ? 'batch' : 'batches'} ·{' '}
              {kpiData.totalSessions} sessions counted
              {kpiData.atRiskCount > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-semibold text-rose-700">
                    {kpiData.atRiskCount} below {LOW_ATTENDANCE_PERCENT}%
                  </span>
                </>
              )}
            </button>
          </p>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-2 rounded-[22px] bg-[var(--card)] border border-[var(--border)] shadow-[var(--shadow-card)]">
        <div
          role="tablist"
          aria-label="Attendance views"
          className="flex flex-wrap max-w-full items-center p-1 rounded-[22px] sm:rounded-full bg-[var(--panel)]"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-11 rounded-full text-xs font-bold transition-all cursor-pointer ${selected ? 'text-white shadow-md' : 'text-[var(--mute)] hover:text-[var(--text)]'}`}
                style={{ background: selected ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent' }}
              >
                {tab.icon}
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.long}</span>
                {tab.id === 'analytics' && atRisk.length > 0 && (
                  <span
                    className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
                    style={{
                      background: selected ? 'rgba(255,255,255,0.25)' : 'var(--danger-bg)',
                      color: selected ? '#fff' : '#b53c37',
                    }}
                  >
                    {atRisk.length}
                    <span className="sr-only"> students to follow up</span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Daily marking */}
      {activeTab === 'marking' && (
        <div id="panel-marking" role="tabpanel" aria-labelledby="tab-marking" className="space-y-6">
          <section className="panel p-5 sm:p-7 shadow-xs border border-slate-200/90 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Mark attendance</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {formattedDateLabel}
                  {isTodaySelected ? ' · today' : ''}
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/90 p-1 text-xs shrink-0 self-start md:self-auto">
                <button
                  type="button"
                  onClick={() => handleDateShift(-1)}
                  className="px-2.5 py-2 min-h-10 rounded-lg text-slate-700 hover:bg-white hover:shadow-2xs flex items-center gap-1 cursor-pointer font-medium"
                  title="Previous class day"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={handleSetToday}
                  aria-pressed={isTodaySelected}
                  className={`px-3 py-2 min-h-10 rounded-lg font-semibold border cursor-pointer ${
                    isTodaySelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-800 border-slate-200/90 hover:bg-slate-50'
                  }`}
                  title="Jump to today"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleDateShift(1)}
                  disabled={!canGoNext}
                  className="px-2.5 py-2 min-h-10 rounded-lg text-slate-700 hover:bg-white hover:shadow-2xs flex items-center gap-1 cursor-pointer font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                  title={canGoNext ? 'Next class day' : 'Attendance cannot be marked for a future day'}
                >
                  <span>Next</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Selection form */}
            <form
              action="/attendance"
              onSubmit={(e) => {
                e.preventDefault()
                navigateWithParams(courseInput, dateInput)
              }}
              className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 grid grid-cols-1 md:grid-cols-[1.6fr_1.2fr_auto] gap-4 items-end"
            >
              <label className="grid gap-2 text-sm font-semibold text-slate-800">
                <span className="flex items-center justify-between gap-2">
                  <span>Course</span>
                  {courseInput && (
                    <button
                      type="button"
                      disabled={pinBusy}
                      onClick={() => void setPinned(courseInput, !courseIsPinned)}
                      aria-pressed={courseIsPinned}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                    >
                      {courseIsPinned ? <PinOff size={13} aria-hidden="true" /> : <Pin size={13} aria-hidden="true" />}
                      {courseIsPinned ? 'Unpin course' : 'Pin course'}
                    </button>
                  )}
                </span>
                <select
                  name="courseId"
                  required
                  value={courseInput}
                  onChange={(e) => {
                    setCourseInput(e.target.value)
                    if (e.target.value) {
                      navigateWithParams(e.target.value, dateInput)
                    }
                  }}
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium shadow-2xs cursor-pointer"
                >
                  <option value="">Choose a course batch...</option>
                  {categories.map((cat) => {
                    const catCourses = courses.filter((c) => c.categoryId === cat.id)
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
                  {courses.some((c) => !c.categoryId) && (
                    <optgroup label="Other / Uncategorized">
                      {courses
                        .filter((c) => !c.categoryId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </label>

              <label className="grid gap-2 text-sm font-semibold text-slate-800">
                <span>Session date</span>
                <input
                  name="date"
                  type="date"
                  required
                  max={today}
                  value={dateInput}
                  onChange={(e) => {
                    setDateInput(e.target.value)
                    if (courseInput && e.target.value) {
                      navigateWithParams(courseInput, e.target.value)
                    }
                  }}
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium shadow-2xs cursor-pointer"
                />
              </label>

              <button
                type="submit"
                disabled={isPending || isFutureDate}
                className="btn-primary min-h-12 px-6 rounded-xl text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isPending ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Loading…</span>
                  </>
                ) : (
                  <>
                    <Users size={16} aria-hidden="true" />
                    <span>Load roster</span>
                  </>
                )}
              </button>
            </form>

            {isFutureDate && (
              <p role="alert" className="text-sm font-semibold text-rose-700">
                {formatIndiaDate(activeDate, { weekday: true })} has not happened yet. Attendance can only be marked for
                today or an earlier day.
              </p>
            )}
            {!isFutureDate && isSunday && (
              <p className="text-sm text-slate-600">This is a Sunday. Mark it only if there was a class.</p>
            )}

            {selectedCourseId && selectedDate ? (
              <AttendanceMarking
                key={`${selectedCourseId}:${selectedDate}`}
                courseId={selectedCourseId}
                sessionDate={selectedDate}
                roster={roster}
                courseName={selectedCourseObj?.name}
                categoryName={selectedCourseObj?.categoryName || courseCategoryMap[selectedCourseId]}
                duration={selectedCourseObj?.duration}
              />
            ) : (
              <div className="pt-2">
                <AttendanceToday
                  courses={quickCourses}
                  progress={progress}
                  date={activeDate}
                  isToday={isTodaySelected}
                  pinBusy={pinBusy}
                  pinError={pinError}
                  onOpen={(id) => {
                    setCourseInput(id)
                    navigateWithParams(id, dateInput)
                  }}
                  onTogglePin={(id, pin) => void setPinned(id, pin)}
                />
              </div>
            )}
          </section>
        </div>
      )}

      {/* Analytics */}
      {activeTab === 'analytics' && (
        <div id="panel-analytics" role="tabpanel" aria-labelledby="tab-analytics" className="space-y-6">
          {insightsLoaded ? (
            <AtRiskPanel students={atRisk} />
          ) : (
            <p role="status" className="panel p-6 text-sm text-slate-500">
              Loading who needs a follow-up…
            </p>
          )}

          <section className="panel shadow-xs border border-slate-200/90 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
              <div>
                <h2 className="text-base font-bold text-slate-900">Attendance by course</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Share of counted sessions attended. Exempt days are left out. Below {LOW_ATTENDANCE_PERCENT}% is
                  flagged.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCourseSummaryCSV}
                disabled={!courseReports || courseReports.length === 0}
                className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs self-start sm:self-auto"
                title="Export course summary to CSV"
              >
                <Download size={13} aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="data-wrap stack-table" role="region" aria-label="Attendance by course" tabIndex={0}>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold uppercase text-slate-900 tracking-wider">
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center">Students</th>
                    <th className="py-3 px-4 text-center">Sessions</th>
                    <th className="py-3 px-4 text-center">Attended</th>
                    <th className="py-3 px-4 min-w-[180px]">Rate</th>
                    <th className="py-3 px-4 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(courseReports ?? []).map((row) => {
                    const categoryName = courseCategoryMap[row.course_id]
                    const pct = Number(row.attendance_percent || 0)
                    const isHealthy = pct >= 85
                    const isFair = pct >= LOW_ATTENDANCE_PERCENT && pct < 85
                    const isAtRisk = pct < LOW_ATTENDANCE_PERCENT
                    const isSelected = row.course_id === selectedCourseId

                    return (
                      <tr
                        key={row.course_id}
                        className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-slate-50' : ''}`}
                      >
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
                        <td className="py-3.5 px-4 text-center font-medium text-slate-700">{row.present_sessions}</td>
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
                              {isAtRisk && <span className="text-[11px] font-bold text-rose-700">Low</span>}
                            </div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  isHealthy ? 'bg-emerald-600' : isFair ? 'bg-amber-500' : 'bg-rose-600'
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
                            className="min-h-10 text-xs font-semibold text-slate-900 hover:underline cursor-pointer"
                          >
                            {isSelected ? 'Viewing' : 'View students'}
                            <span className="sr-only"> of {row.course_name}</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {courseReports?.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No attendance has been marked yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {!selectedCourseId && courseReports.length > 0 && (
            <p className="text-sm text-slate-500">
              Choose &ldquo;View students&rdquo; on a course to see each student&rsquo;s recent pattern and its monthly
              register.
            </p>
          )}

          {selectedCourseId && (
            <section className="panel shadow-xs border border-slate-200/90 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Students{selectedCourseObj ? ` · ${selectedCourseObj.name}` : ''}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Attendance so far, the last 14 sessions (green attended, red absent), and the change on the month
                    before.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportStudentCSV}
                  disabled={!studentReports || studentReports.length === 0}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs self-start sm:self-auto"
                  title="Export student breakdown to CSV"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="data-wrap stack-table" role="region" aria-label="Student attendance" tabIndex={0}>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold uppercase text-slate-900 tracking-wider">
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4 text-center">Sessions</th>
                      <th className="py-3 px-4 text-center">Attended</th>
                      <th className="py-3 px-4 min-w-[150px]">Rate</th>
                      <th className="py-3 px-4">Last 14 sessions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {(studentReports ?? []).map((row) => {
                      const pct = Number(row.attendance_percent || 0)
                      const isHealthy = pct >= 85
                      const isFair = pct >= LOW_ATTENDANCE_PERCENT && pct < 85
                      const insight = insights[insightKey(row.course_id, row.register_id)]

                      return (
                        <tr key={row.register_id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            <Link
                              href={`/students/${row.register_id}`}
                              className="inline-flex min-h-6 items-center hover:underline"
                            >
                              {row.student_name}
                            </Link>
                            <span className="ml-2 font-mono text-xs font-normal text-slate-500">
                              #{row.register_id}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center text-slate-600">{row.sessions}</td>
                          <td className="py-3 px-4 text-center font-medium text-slate-700">{row.present_sessions}</td>
                          <td className="py-3 px-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span
                                  className={`font-bold ${
                                    isHealthy ? 'text-emerald-700' : isFair ? 'text-amber-700' : 'text-rose-700'
                                  }`}
                                >
                                  {pct.toFixed(1)}%
                                </span>
                                <TrendBadge trend={insight?.trend ?? null} />
                              </div>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isHealthy ? 'bg-emerald-600' : isFair ? 'bg-amber-500' : 'bg-rose-600'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <SessionStrip days={insight?.strip ?? []} />
                          </td>
                        </tr>
                      )
                    })}
                    {studentReports?.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500 text-xs">
                          No attendance has been marked for this course yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {insightsLoaded && selectedCourseId && register && selectedCourseObj && (
            <AttendanceRegister
              courseName={selectedCourseObj.name}
              register={register}
              onMonthChange={(month) => navigateWithParams(selectedCourseId, dateInput, { month })}
            />
          )}
        </div>
      )}

      {/* Records */}
      {activeTab === 'records' && (
        <div id="panel-records" role="tabpanel" aria-labelledby="tab-records">
          {recordsScope && (
            <div
              role="group"
              aria-label="Whose records"
              className="mb-4 inline-flex rounded-full border border-slate-200 bg-white p-1 text-xs font-semibold"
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
                    recordsScope === value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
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
