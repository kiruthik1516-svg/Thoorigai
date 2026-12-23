'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { apiErrorMessage } from '@/lib/api/error-message'
import {
  Check,
  X,
  Clock,
  Shield,
  Search,
  UserCheck,
  UserX,
  Sparkles,
  AlertCircle,
  CalendarDays,
  CalendarOff,
  GraduationCap,
  Filter,
} from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'

type Status = 'Present' | 'Absent' | 'Exempt'
export type RosterStudent = {
  registerId: number
  name: string
  status: string | null
  endedOn?: string
  offDay?: boolean
  /** The student's batch starts after this session. Only listed when an old mark exists, which can only be cleared. */
  startsOn?: string
  /** Who made this mark, when it was not the signed-in person. */
  markedBy?: string
}
export type NotStartedStudent = { registerId: number; name: string; startsOn: string }
const statuses: Status[] = ['Present', 'Absent', 'Exempt']

interface AttendanceMarkingProps {
  courseId: string
  sessionDate: string
  roster: RosterStudent[]
  /** Students whose batch starts after this session; they are named under the header and cannot be marked. */
  notStarted?: NotStartedStudent[]
  /** Students left out because their batch has ended (the course's batches end after a 7 day grace period). */
  endedHidden?: number
  /** Students left out because they do not attend on this session's weekday. */
  offDayHidden?: number
  /** The weekday of the session ("Saturday"). */
  offDayName?: string
  /** Set when the calendar closes classes on this date: nobody is expected, and only an admin can mark anyway. */
  closure?: { title: string; canMarkAnyway: boolean; markingAnyway: boolean } | null
  /** Students left off the roster because classes are closed and nobody marked them. */
  closedHidden?: number
  /** Switches "Mark anyway" (a make-up class on a closed day) on or off. */
  onToggleAnyway?: () => void
  showEnded?: boolean
  onToggleEnded?: () => void
  courseName?: string
  categoryName?: string | null
  duration?: string | null
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2 && parts[0] && parts[parts.length - 1]) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return (name.slice(0, 2) || 'ST').toUpperCase()
}

function formatSessionDate(dateStr: string) {
  try {
    const parts = dateStr.split('-').map(Number)
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return formatIndiaDate(`${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`, {
        weekday: true,
      })
    }
  } catch {
    // Fallback
  }
  return dateStr
}

export function AttendanceMarking({
  courseId,
  sessionDate,
  roster,
  notStarted = [],
  endedHidden = 0,
  offDayHidden = 0,
  offDayName = 'this day',
  closure = null,
  closedHidden = 0,
  onToggleAnyway,
  showEnded = false,
  onToggleEnded,
  courseName,
  categoryName,
  duration,
}: AttendanceMarkingProps) {
  const router = useRouter()
  const [rows, setRows] = useState(roster)

  // Ended batches and students who do not attend on this weekday are left out until asked for, under one toggle.
  const hiddenCount = endedHidden + offDayHidden
  const hasEnded = endedHidden > 0 || rows.some((row) => row.endedOn)
  const hasOffDay = offDayHidden > 0 || rows.some((row) => !row.endedOn && row.offDay)
  const plural = (n: number) => (n === 1 ? 'student' : 'students')
  const toggleLabel = showEnded
    ? hasOffDay && !hasEnded
      ? `Hide students not in class on ${offDayName}`
      : hasOffDay
        ? 'Hide ended and off-day students'
        : 'Hide ended students'
    : endedHidden > 0 && offDayHidden > 0
      ? `Show ${hiddenCount} hidden students`
      : offDayHidden > 0
        ? `Show ${offDayHidden} ${plural(offDayHidden)} not in class on ${offDayName}`
        : `Show ${endedHidden} ended ${plural(endedHidden)}`
  const [saving, setSaving] = useState<number[]>([])
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'unmarked' | 'Present' | 'Absent' | 'Exempt'>('all')

  // Compute real-time session statistics
  const presentCount = rows.filter((r) => r.status === 'Present').length
  const absentCount = rows.filter((r) => r.status === 'Absent').length
  const exemptCount = rows.filter((r) => r.status === 'Exempt' || r.status === 'Excused').length
  const unmarkedCount = rows.filter((r) => !r.status).length
  const markedCount = rows.length - unmarkedCount
  const completionPct = rows.length > 0 ? Math.round((markedCount / rows.length) * 100) : 0
  const presentPct = rows.length > 0 ? Math.round((presentCount / rows.length) * 100) : 0

  const filteredRows = useMemo(() => {
    let list = rows
    if (statusFilter === 'unmarked') {
      list = list.filter((r) => !r.status)
    } else if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter)
    }

    if (!searchTerm.trim()) return list
    const term = searchTerm.toLowerCase().trim()
    return list.filter((r) => r.name.toLowerCase().includes(term) || String(r.registerId).includes(term))
  }, [rows, statusFilter, searchTerm])

  const updateRow = (registerId: number, changes: Partial<RosterStudent>) =>
    setRows((current) => current.map((row) => (row.registerId === registerId ? { ...row, ...changes } : row)))

  /**
   * Marks a status; choosing the status a student already has clears the mark. A mark made by someone
   * else is only changed after asking, unless `overwrite` says that has already happened.
   */
  async function setStatus(
    registerId: number,
    status: Status,
    { toggle = false, overwrite = false, askOnConflict = true } = {},
  ) {
    const row = rows.find((r) => r.registerId === registerId)
    if (!row) return
    const { name, markedBy } = row
    const previous = row.status
    const clearing = toggle && previous === status
    const next = clearing ? null : status
    if (row.startsOn && !clearing) {
      setMessage(`${name}'s batch starts on ${formatIndiaDate(row.startsOn)}, so this date cannot be marked.`)
      return
    }
    const question = clearing ? 'Clear it?' : `Change it to ${status}?`
    let replace = overwrite
    if (markedBy && previous && !replace) {
      if (previous === next) return
      if (!window.confirm(`${markedBy} marked ${name} as ${previous}. ${question}`)) return
      replace = true
    }

    const send = (confirmed: boolean) =>
      clearing
        ? fetch(
            `/api/attendance?studentId=${registerId}&courseId=${encodeURIComponent(courseId)}&sessionDate=${sessionDate}${confirmed ? '&overwrite=1' : ''}`,
            { method: 'DELETE' },
          )
        : fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentId: registerId,
              courseId,
              sessionDate,
              status,
              ...(confirmed ? { overwrite: true } : {}),
            }),
          })

    updateRow(registerId, { status: next })
    setSaving((current) => [...current, registerId])
    setMessage(clearing ? 'Clearing attendance…' : 'Saving attendance…')
    try {
      let response = await send(replace)
      if (response.status === 409) {
        // Someone else marked this student after the page was loaded.
        const body = await response.json().catch(() => null)
        if (body?.error?.code === 'ATTENDANCE_MARKED_BY_OTHER') {
          if (!askOnConflict || !window.confirm(`${body.error.message} ${question}`)) {
            updateRow(registerId, { status: body.existing.status, markedBy: body.existing.markedBy })
            setMessage(`Kept ${body.existing.markedBy}'s mark for ${name}.`)
            return
          }
          response = await send(true)
        } else {
          throw new Error(apiErrorMessage(body, 'Could not save attendance. Please retry.'))
        }
      }
      if (!response.ok) {
        throw new Error(
          apiErrorMessage(await response.json().catch(() => null), 'Could not save attendance. Please retry.'),
        )
      }
      updateRow(registerId, { markedBy: undefined })
      setMessage(clearing ? `Attendance cleared for ${name}.` : `Attendance saved for ${name}.`)
      router.refresh()
    } catch (error) {
      updateRow(registerId, { status: previous })
      setMessage(error instanceof Error ? error.message : 'Could not save attendance. Please retry.')
    } finally {
      setSaving((current) => current.filter((id) => id !== registerId))
    }
  }

  const markAllPresent = () => {
    const open = rows.filter((row) => !row.startsOn)
    const othersDiffer = open.filter((row) => row.markedBy && row.status && row.status !== 'Present')
    const one = othersDiffer.length === 1
    const replace =
      othersDiffer.length > 0 &&
      window.confirm(
        `${othersDiffer.length} ${one ? 'student was' : 'students were'} marked by someone else. Change ${one ? 'that mark' : 'those marks'} to Present too?`,
      )
    for (const row of open) {
      // Someone else's mark is left alone unless it differs and the person agreed to change it.
      if (row.markedBy && row.status && !(replace && othersDiffer.includes(row))) continue
      void setStatus(row.registerId, 'Present', { overwrite: Boolean(row.markedBy), askOnConflict: false })
    }
  }

  const markRemainingAbsent = () => {
    for (const row of rows.filter((r) => !r.status && !r.startsOn)) {
      void setStatus(row.registerId, 'Absent', { askOnConflict: false })
    }
  }

  const getStatusButtonClass = (status: Status, isSelected: boolean) => {
    if (isSelected) {
      switch (status) {
        case 'Present':
          return 'bg-[#1b7a4b] text-white border-[#1b7a4b] shadow-sm font-bold ring-2 ring-emerald-500/30'
        case 'Absent':
          return 'bg-[#b53c37] text-white border-[#b53c37] shadow-sm font-bold ring-2 ring-rose-500/30'
        case 'Exempt':
          return 'bg-[#0284c7] text-white border-[#0284c7] shadow-sm font-bold ring-2 ring-sky-500/30'
      }
    }
    switch (status) {
      case 'Present':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[#1b7a4b] hover:bg-[var(--success-bg)] hover:text-[#1b7a4b] font-medium'
      case 'Absent':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[#b53c37] hover:bg-[var(--danger-bg)] hover:text-[#b53c37] font-medium'
      case 'Exempt':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[#0284c7] hover:bg-sky-50 hover:text-[#0284c7] font-medium'
    }
  }

  const markerNote = (row: RosterStudent) =>
    row.status && row.markedBy ? <span className="text-[11px] text-slate-500">by {row.markedBy}</span> : null

  const startsBadge = (row: RosterStudent) =>
    row.startsOn ? (
      <span className="text-[11px] font-semibold text-amber-800">Starts {formatIndiaDate(row.startsOn)}</span>
    ) : null

  // Still on the roster and fully markable (the grace period), but the batch is over: flagged the
  // same way a not-yet-started student is, instead of looking like an ordinary active student.
  const endedBadge = (row: RosterStudent) =>
    row.endedOn ? (
      <span className="text-[11px] font-semibold text-amber-800">Batch ended {formatIndiaDate(row.endedOn)}</span>
    ) : !row.endedOn && row.offDay ? (
      <span className="text-[11px] font-semibold text-slate-600">No class on {offDayName}</span>
    ) : null

  const statusPill = (row: RosterStudent) =>
    row.status ? (
      <span
        className={`inline-flex items-center gap-1 font-medium text-[11px] ${
          row.status === 'Present' ? 'text-emerald-700' : row.status === 'Absent' ? 'text-rose-700' : 'text-sky-700'
        }`}
      >
        {row.status === 'Excused' ? 'Exempt' : row.status}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 font-medium text-[11px] text-slate-500">Not marked yet</span>
    )

  const savingBadge = (row: RosterStudent) =>
    saving.includes(row.registerId) && (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--g1)] font-medium">
        <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--g1)] border-t-transparent animate-spin" />
        Saving…
      </span>
    )

  // A day classes are closed: the notice says why, and with nobody marked there is nothing else to show.
  const closedNotice = closure ? (
    <section
      aria-label="Classes closed"
      data-testid="classes-closed-notice"
      className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <CalendarOff size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-bold">
            Classes are closed on {formatSessionDate(sessionDate)}: {closure.title}
          </p>
          <p className="text-xs sm:text-sm text-amber-900">
            {closure.markingAnyway
              ? 'You are marking a make-up class. What you save counts in attendance, like any other session.'
              : closedHidden > 0
                ? `Nobody is expected, so ${closedHidden} ${closedHidden === 1 ? 'student is' : 'students are'} left off the list.${
                    closure.canMarkAnyway ? '' : ' Only an admin can mark attendance on a closed day.'
                  }`
                : closure.canMarkAnyway
                  ? 'Nobody is expected.'
                  : 'Nobody is expected. Only an admin can mark attendance on a closed day.'}
          </p>
        </div>
      </div>
      {closure.canMarkAnyway && onToggleAnyway && (
        <button
          type="button"
          onClick={onToggleAnyway}
          className="min-h-10 shrink-0 cursor-pointer rounded-xl border border-amber-400 bg-white px-4 py-1.5 text-xs font-semibold text-amber-900 shadow-2xs transition-all hover:bg-amber-100 sm:text-sm"
          data-testid="mark-anyway"
        >
          {closure.markingAnyway ? 'Stop marking this day' : 'Mark anyway'}
        </button>
      )}
    </section>
  ) : null

  if (closure && !closure.markingAnyway && rows.length === 0) {
    return <div className="mt-6 pt-6 border-t border-slate-200/80 space-y-6">{closedNotice}</div>
  }

  return (
    <div className="mt-6 pt-6 border-t border-slate-200/80 space-y-6">
      {closedNotice}
      {/* 1. Active Session Header & Progress Overview */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-white via-[var(--g4)] to-slate-50 border border-slate-200/90 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--g1)]">
                <GraduationCap size={13} />
                Active Session
              </span>
              {categoryName && (
                <span className="inline-flex items-center text-xs font-semibold text-[var(--g1b)]">{categoryName}</span>
              )}
              {duration && (
                <span className="inline-flex items-center text-xs font-medium text-slate-500">{duration}</span>
              )}
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <span>{courseName || 'Course Session'}</span>
            </h3>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
                <CalendarDays size={15} className="text-[var(--g1)]" />
                {formatSessionDate(sessionDate)}
              </span>
              <span className="hidden text-slate-300 sm:inline">•</span>
              <span className="whitespace-nowrap font-medium text-slate-700">
                {rows.length} {rows.length === 1 ? 'student enrolled' : 'students enrolled'}
              </span>
              {onToggleEnded && (hiddenCount > 0 || showEnded) && (
                <>
                  <span className="hidden text-slate-300 sm:inline">•</span>
                  <button
                    type="button"
                    onClick={onToggleEnded}
                    className="basis-full text-left font-semibold text-[var(--g1b)] hover:underline cursor-pointer sm:basis-auto"
                    data-testid="toggle-ended-students"
                  >
                    {toggleLabel}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Progress Indicator */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs w-full lg:w-auto lg:min-w-[260px] lg:max-w-xs space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Marking Progress</span>
              <span className="font-bold text-slate-900">
                {markedCount} of {rows.length} ({completionPct}%)
              </span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
              {rows.length > 0 && (
                <>
                  <div
                    style={{ width: `${(presentCount / rows.length) * 100}%` }}
                    className="bg-emerald-500 h-full transition-all duration-300"
                    title={`Present: ${presentCount}`}
                  />
                  <div
                    style={{ width: `${(absentCount / rows.length) * 100}%` }}
                    className="bg-rose-500 h-full transition-all duration-300"
                    title={`Absent: ${absentCount}`}
                  />
                  <div
                    style={{ width: `${(exemptCount / rows.length) * 100}%` }}
                    className="bg-sky-500 h-full transition-all duration-300"
                    title={`Exempt: ${exemptCount}`}
                  />
                </>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
              <span>{unmarkedCount === 0 ? '✓ All marked' : `${unmarkedCount} remaining`}</span>
              <span className="font-medium text-emerald-700">{presentPct}% attendance rate</span>
            </div>
          </div>
        </div>

        {/* Live Session Counter Badges */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-700 mr-1">Roster Stats:</span>
          <span className="inline-flex items-center gap-1.5 text-slate-800 font-semibold">
            Total: <strong>{rows.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
            Present:{' '}
            <strong>
              {presentCount} ({presentPct}%)
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-800 font-semibold">
            Absent: <strong>{absentCount}</strong>
          </span>
          {exemptCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-sky-800 font-semibold">
              Exempt: <strong>{exemptCount}</strong>
            </span>
          )}
          {unmarkedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[var(--g1b)] font-semibold animate-pulse">
              Unmarked: <strong>{unmarkedCount}</strong>
            </span>
          )}
        </div>
      </div>

      {notStarted.length > 0 && (
        <p className="text-xs sm:text-sm text-slate-600" data-testid="not-started-students">
          <span className="font-semibold text-slate-700">Not started yet:</span>{' '}
          {notStarted
            .slice(0, 5)
            .map((student) => `${student.name} (starts ${formatIndiaDate(student.startsOn)})`)
            .join(', ')}
          {notStarted.length > 5 && ` and ${notStarted.length - 5} more`}
        </p>
      )}

      {/* 2. Roster Controls: Search, Quick Filters & Bulk Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search student or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-10 pl-9 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white shadow-2xs focus:border-[var(--g1)] focus:ring-2 focus:ring-[var(--g4)] transition-all"
              aria-label="Filter roster students"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Status Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('unmarked')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === 'unmarked'
                  ? 'bg-[var(--g1)] text-white font-semibold shadow-2xs'
                  : unmarkedCount > 0
                    ? 'text-[var(--g1b)] bg-[var(--g4)] hover:bg-[var(--g5)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unmarked ({unmarkedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Present')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === 'Present'
                  ? 'bg-emerald-700 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Present ({presentCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Absent')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === 'Absent'
                  ? 'bg-rose-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Absent ({absentCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Exempt')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === 'Exempt'
                  ? 'bg-sky-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Exempt ({exemptCount})
            </button>
          </div>
        </div>

        {/* Bulk Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-h-10 py-1.5 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border border-emerald-300 text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100 shadow-2xs transition-all cursor-pointer"
            disabled={rows.length === 0}
            onClick={markAllPresent}
          >
            <UserCheck size={16} className="text-emerald-700" />
            <span>Mark all present</span>
          </button>

          {unmarkedCount > 0 && (
            <button
              type="button"
              className="min-h-10 py-1.5 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border border-rose-300 text-rose-800 bg-rose-50/80 hover:bg-rose-100 shadow-2xs transition-all cursor-pointer"
              disabled={rows.length === 0}
              onClick={markRemainingAbsent}
            >
              <UserX size={16} className="text-rose-700" />
              <span>Mark remaining as absent</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Feedback Status Message Banner */}
      <div className="min-h-6 flex items-center">
        <p
          role="status"
          aria-live="polite"
          className={`text-xs sm:text-sm font-medium transition-all ${
            message.includes('Could not') || message.includes('offline')
              ? 'text-rose-600 flex items-center gap-1.5'
              : message.includes('Saving')
                ? 'text-[var(--g1)] flex items-center gap-1.5'
                : 'text-slate-600'
          }`}
        >
          {message}
        </p>
      </div>

      {/* 4. Student Roster Table */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center bg-slate-50/60 space-y-2">
          <GraduationCap size={36} className="mx-auto text-slate-400 mb-2" />
          <p className="text-base font-semibold text-slate-800">
            {offDayHidden > 0
              ? `No students have class on ${offDayName}`
              : endedHidden > 0
                ? 'No current students in this course'
                : notStarted.length > 0
                  ? 'No students have started yet'
                  : 'No students enrolled in this course'}
          </p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            {endedHidden > 0
              ? `${endedHidden} ${endedHidden === 1 ? 'student has' : 'students have'} finished their batch${
                  offDayHidden > 0 ? ` and ${offDayHidden} do not attend on ${offDayName}` : ''
                }. Show them to mark a catch-up session.`
              : offDayHidden > 0
                ? `${offDayHidden} ${offDayHidden === 1 ? 'student does' : 'students do'} not attend on ${offDayName}. Show them to mark a make-up session.`
                : notStarted.length > 0
                  ? 'Their batches start after this date.'
                  : 'Please select another course or enroll students in this curriculum to view and mark attendance.'}
          </p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 p-8 text-center bg-slate-50 space-y-3">
          <p className="text-sm text-slate-700 font-medium">
            No students found matching <span className="font-semibold text-slate-900">&ldquo;{searchTerm}&rdquo;</span>{' '}
            {statusFilter !== 'all' && `with status ${statusFilter}`}
          </p>
          <div className="flex items-center justify-center gap-2">
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-3 py-1.5 text-xs font-semibold text-[var(--g1)] bg-[var(--g4)] rounded-lg hover:bg-[var(--g4)] transition-all cursor-pointer"
              >
                Clear search query
              </button>
            )}
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-all cursor-pointer"
              >
                Reset status filter
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Phones: one card per student with full-width status buttons (mobile audit). */}
          <ul className="md:hidden space-y-3" aria-label="Roster">
            {filteredRows.map((row) => (
              <li
                key={row.registerId}
                data-roster-student
                className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-2xs"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--g4)] text-[var(--text-heading)] font-bold text-xs flex items-center justify-center shrink-0 border border-[var(--g5)] shadow-2xs">
                    {getInitials(row.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/students/${row.registerId}`}
                      className="block font-semibold text-slate-900 text-base leading-snug break-words hover:text-[var(--g1)]"
                    >
                      {row.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">#{row.registerId}</span>
                      {statusPill(row)}
                      {markerNote(row)}
                      {startsBadge(row)}
                      {endedBadge(row)}
                      {savingBadge(row)}
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Attendance for ${row.name}`}>
                  {statuses.map((status) => {
                    const isSelected = row.status === status
                    return (
                      <button
                        key={status}
                        type="button"
                        aria-label={`${status} for ${row.name}`}
                        aria-pressed={isSelected}
                        disabled={saving.includes(row.registerId)}
                        onClick={() => void setStatus(row.registerId, status, { toggle: true })}
                        title={isSelected ? 'Click again to clear this mark' : undefined}
                        className={`min-h-12 px-2 rounded-xl border text-sm transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${getStatusButtonClass(
                          status,
                          isSelected,
                        )}`}
                      >
                        {isSelected && <Check size={14} strokeWidth={3} className="shrink-0" />}
                        <span>{status}</span>
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>

          {/* Bulk action and progress stay in reach at the bottom of the screen on phones. */}
          <div className="md:hidden mobile-action-bar -mx-1 rounded-2xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur p-3 shadow-lg flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-700">
              {markedCount} of {rows.length} marked
            </span>
            <button
              type="button"
              className="min-h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
              disabled={rows.length === 0}
              onClick={markAllPresent}
            >
              <UserCheck size={16} className="text-emerald-700" />
              <span>All present</span>
            </button>
          </div>

          <div
            role="region"
            aria-label="Attendance register"
            tabIndex={0}
            className="hidden md:block overflow-x-auto rounded-xl border border-[var(--border)] shadow-xs bg-[var(--card)]"
          >
            <table className="w-full min-w-[680px] text-left">
              <thead className="bg-slate-50/90 border-b border-slate-200">
                <tr>
                  <th scope="col" className="p-4 font-bold text-slate-700 text-xs uppercase tracking-wider w-[42%]">
                    Student Information
                  </th>
                  {statuses.map((status) => (
                    <th
                      key={status}
                      scope="col"
                      className="p-3 text-center font-bold text-slate-700 text-xs uppercase tracking-wider"
                    >
                      {status}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row, index) => (
                  <tr key={row.registerId} data-roster-student className="hover:bg-slate-50/80 transition-colors">
                    <th scope="row" className="p-4 font-normal">
                      <div className="flex items-center gap-3">
                        {/* Avatar Initials Badge */}
                        <div className="w-10 h-10 rounded-xl bg-[var(--g4)] text-[var(--text-heading)] font-bold text-xs flex items-center justify-center shrink-0 border border-[var(--g5)] shadow-2xs">
                          {getInitials(row.name)}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/students/${row.registerId}`}
                              className="inline-block max-w-full min-h-6 leading-6 font-semibold text-slate-900 hover:text-[var(--g1)] text-sm sm:text-base hover:underline truncate"
                            >
                              {row.name}
                            </Link>
                            <span className="font-mono text-xs text-slate-500">#{row.registerId}</span>
                            {savingBadge(row)}
                            {startsBadge(row)}
                            {endedBadge(row)}
                          </div>

                          {/* Status hint pill for immediate row scanning */}
                          <div className="mt-1 flex items-center gap-2">
                            {statusPill(row)}
                            {markerNote(row)}
                          </div>
                        </div>
                      </div>
                    </th>

                    {statuses.map((status, statusIndex) => {
                      const isSelected = row.status === status
                      return (
                        <td key={status} className="p-3 text-center">
                          <button
                            type="button"
                            data-student-index={index}
                            data-attendance-status={statusIndex}
                            aria-label={`${status} for ${row.name}`}
                            aria-pressed={isSelected}
                            disabled={saving.includes(row.registerId)}
                            onKeyDown={(event) => {
                              if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                                event.preventDefault()
                                const next =
                                  (statusIndex + (event.key === 'ArrowRight' ? 1 : statuses.length - 1)) %
                                  statuses.length
                                void setStatus(row.registerId, statuses[next])
                              }
                              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                                event.preventDefault()
                                const targetIndex = Math.max(
                                  0,
                                  Math.min(filteredRows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                                )
                                document
                                  .querySelector<HTMLButtonElement>(
                                    `button[data-student-index="${targetIndex}"][data-attendance-status="${statusIndex}"]`,
                                  )
                                  ?.focus()
                              }
                              // Quick single-key shortcuts
                              const key = event.key.toLowerCase()
                              if (key === 'p') {
                                event.preventDefault()
                                void setStatus(row.registerId, 'Present')
                              } else if (key === 'a') {
                                event.preventDefault()
                                void setStatus(row.registerId, 'Absent')
                              } else if (key === 'e') {
                                event.preventDefault()
                                void setStatus(row.registerId, 'Exempt')
                              }
                            }}
                            onClick={() => void setStatus(row.registerId, status, { toggle: true })}
                            title={isSelected ? 'Click again to clear this mark' : undefined}
                            className={`w-full min-h-10 sm:min-h-11 px-3 py-2 rounded-full border text-xs sm:text-sm transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:ring-2 focus-visible:ring-[var(--g1)] inline-flex items-center justify-center gap-1.5 ${getStatusButtonClass(
                              status,
                              isSelected,
                            )}`}
                          >
                            {isSelected ? (
                              <>
                                <Check size={14} strokeWidth={3} className="shrink-0" />
                                <span>{status}</span>
                              </>
                            ) : (
                              <span>{status}</span>
                            )}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 5. Keyboard Navigation Hint Footer */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
        <span className="keyboard-only-hint flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-700">💡 Fast Marking:</span>
          <span>Use Arrow keys to navigate rows. Press</span>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700 shadow-2xs">
            P
          </kbd>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700 shadow-2xs">
            A
          </kbd>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700 shadow-2xs">
            E
          </kbd>
          <span>for instant status (Present, Absent, Exempt).</span>
        </span>
        <span className="text-[11px] text-slate-500">All changes save automatically</span>
      </div>
    </div>
  )
}
