'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { apiErrorMessage } from '@/lib/api/error-message'
import { attendancePercent, isExemptStatus, tallyAttendance } from '@/lib/attendance'
import { Check, X, Search, UserCheck, UserX, CalendarDays, GraduationCap, Undo2, ArrowLeft } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'

type Status = 'Present' | 'Absent' | 'Exempt'
type Student = { registerId: number; name: string; status: string | null }
type Mark = { registerId: number; status: Status | null }
const statuses: Status[] = ['Present', 'Absent', 'Exempt']

interface AttendanceMarkingProps {
  courseId: string
  sessionDate: string
  roster: Student[]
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

/** Runs the jobs a few at a time so a whole class saves quickly without flooding the server. */
async function runPool<T>(items: T[], size: number, job: (item: T) => Promise<void>) {
  let next = 0
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]
      await job(item)
    }
  })
  await Promise.all(workers)
}

const UNDO_WINDOW_MS = 15000

export function AttendanceMarking({
  courseId,
  sessionDate,
  roster,
  courseName,
  categoryName,
  duration,
}: AttendanceMarkingProps) {
  const router = useRouter()
  const [rows, setRows] = useState(roster)
  const [saving, setSaving] = useState<number[]>([])
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'unmarked' | 'Present' | 'Absent' | 'Exempt'>('all')
  // After a bulk change: what each student had before, so one tap puts it back.
  const [undo, setUndo] = useState<{ marks: Mark[] } | null>(null)
  // Marks a bulk change could not save, so they can be retried.
  const [failed, setFailed] = useState<Mark[]>([])
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rowsRef = useRef(rows)
  rowsRef.current = rows

  const presentCount = rows.filter((r) => r.status === 'Present').length
  const absentCount = rows.filter((r) => r.status === 'Absent').length
  const exemptCount = rows.filter((r) => isExemptStatus(r.status)).length
  const unmarkedCount = rows.filter((r) => !r.status).length
  const markedCount = rows.length - unmarkedCount
  const completionPct = rows.length > 0 ? Math.round((markedCount / rows.length) * 100) : 0
  // The same rule as everywhere else: exempt students are left out of the rate.
  const rate = attendancePercent(tallyAttendance(rows.map((r) => r.status).filter(Boolean)))

  const filteredRows = useMemo(() => {
    let list = rows
    if (statusFilter === 'unmarked') {
      list = list.filter((r) => !r.status)
    } else if (statusFilter === 'Exempt') {
      list = list.filter((r) => isExemptStatus(r.status))
    } else if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter)
    }

    if (!searchTerm.trim()) return list
    const term = searchTerm.toLowerCase().trim()
    return list.filter((r) => r.name.toLowerCase().includes(term) || String(r.registerId).includes(term))
  }, [rows, statusFilter, searchTerm])

  // Leaving with a save in flight, or a failed one, would silently lose marks.
  const unsaved = saving.length > 0 || failed.length > 0
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
    },
    [],
  )

  /** Saves one mark, or clears it when `status` is null. Throws with the server's message when it fails. */
  const saveMark = useCallback(
    async (registerId: number, status: Status | null) => {
      const response =
        status === null
          ? await fetch(
              `/api/attendance?studentId=${registerId}&courseId=${encodeURIComponent(courseId)}&sessionDate=${sessionDate}`,
              { method: 'DELETE' },
            )
          : await fetch('/api/attendance', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ studentId: registerId, courseId, sessionDate, status }),
            })
      if (!response.ok) {
        throw new Error(
          apiErrorMessage(await response.json().catch(() => null), 'Could not save attendance. Please retry.'),
        )
      }
    },
    [courseId, sessionDate],
  )

  const showStatus = (next: Mark[], previous: Mark[], text: string) => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    setMessage(text)
    if (next.length > 0) {
      setUndo({ marks: previous })
      undoTimer.current = setTimeout(() => setUndo(null), UNDO_WINDOW_MS)
    }
  }

  /** Marks a status; choosing the status a student already has clears the mark. */
  async function setStatus(registerId: number, status: Status, { toggle = false } = {}) {
    const previous = rows.find((row) => row.registerId === registerId)?.status ?? null
    const clearing = toggle && previous === status
    const next = clearing ? null : status
    setUndo(null)
    setRows((current) => current.map((row) => (row.registerId === registerId ? { ...row, status: next } : row)))
    setSaving((current) => [...current, registerId])
    setMessage(clearing ? 'Clearing attendance…' : 'Saving attendance…')
    try {
      await saveMark(registerId, next)
      const name = rows.find((row) => row.registerId === registerId)?.name ?? 'student'
      setMessage(clearing ? `Attendance cleared for ${name}.` : `Attendance saved for ${name}.`)
      router.refresh()
    } catch (error) {
      setRows((current) => current.map((row) => (row.registerId === registerId ? { ...row, status: previous } : row)))
      setMessage(error instanceof Error ? error.message : 'Could not save attendance. Please retry.')
    } finally {
      setSaving((current) => current.filter((id) => id !== registerId))
    }
  }

  /**
   * Saves many marks at once. Students already at the target are skipped, the screen updates straight away,
   * the ones that fail are put back and kept for a retry, and what changed can be undone.
   */
  async function bulkMark(marks: Mark[], doneText: (count: number) => string, { isUndo = false } = {}) {
    const current = new Map(rowsRef.current.map((row) => [row.registerId, (row.status as Status | null) ?? null]))
    const changes = marks.filter((mark) => (current.get(mark.registerId) ?? null) !== mark.status)
    if (changes.length === 0) {
      setMessage('Nothing to change.')
      return
    }
    const previous = changes.map((mark) => ({
      registerId: mark.registerId,
      status: current.get(mark.registerId) ?? null,
    }))
    const target = new Map(changes.map((mark) => [mark.registerId, mark.status]))
    setUndo(null)
    setFailed([])
    setRows((list) =>
      list.map((row) => (target.has(row.registerId) ? { ...row, status: target.get(row.registerId)! } : row)),
    )
    setSaving((list) => [...list, ...changes.map((mark) => mark.registerId)])
    setMessage(`Saving ${changes.length} ${changes.length === 1 ? 'student' : 'students'}…`)
    const failures: Mark[] = []
    let lastError = ''
    await runPool(changes, 4, async (mark) => {
      try {
        await saveMark(mark.registerId, mark.status)
      } catch (error) {
        failures.push(mark)
        lastError = error instanceof Error ? error.message : 'Could not save attendance.'
      }
    })
    const failedIds = new Set(failures.map((mark) => mark.registerId))
    const savedCount = changes.length - failures.length
    if (failures.length > 0) {
      // Put the unsaved students back to what the server still has.
      const before = new Map(previous.map((mark) => [mark.registerId, mark.status]))
      setRows((list) =>
        list.map((row) =>
          failedIds.has(row.registerId) ? { ...row, status: before.get(row.registerId) ?? null } : row,
        ),
      )
      setFailed(failures)
    }
    setSaving((list) => list.filter((id) => !target.has(id)))
    const savedPrevious = previous.filter((mark) => !failedIds.has(mark.registerId))
    if (failures.length > 0) {
      showStatus([], [], `Could not save ${failures.length} of ${changes.length}. ${lastError}`.trim())
      if (savedCount > 0) {
        setUndo({ marks: savedPrevious })
        undoTimer.current = setTimeout(() => setUndo(null), UNDO_WINDOW_MS)
      }
    } else {
      showStatus(isUndo ? [] : savedPrevious, savedPrevious, doneText(savedCount))
    }
    router.refresh()
  }

  const markAllPresent = () =>
    void bulkMark(
      rows.map((row) => ({ registerId: row.registerId, status: 'Present' as const })),
      (count) => `Marked ${count} present.`,
    )

  const markRemaining = (status: 'Present' | 'Absent') =>
    void bulkMark(
      rows.filter((row) => !row.status).map((row) => ({ registerId: row.registerId, status })),
      (count) => `Marked ${count} ${status.toLowerCase()}.`,
    )

  const undoLast = () => {
    if (!undo) return
    const marks = undo.marks
    setUndo(null)
    void bulkMark(marks, () => 'Undone.', { isUndo: true })
  }

  const retryFailed = () => void bulkMark(failed, (count) => `Saved ${count}.`)

  const getStatusButtonClass = (status: Status, isSelected: boolean) => {
    if (isSelected) {
      switch (status) {
        case 'Present':
          return 'bg-[#1b7a4b] text-white border-[#1b7a4b] shadow-sm font-bold'
        case 'Absent':
          return 'bg-[#b53c37] text-white border-[#b53c37] shadow-sm font-bold'
        case 'Exempt':
          return 'bg-slate-600 text-white border-slate-600 shadow-sm font-bold'
      }
    }
    switch (status) {
      case 'Present':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[#1b7a4b] hover:bg-[var(--success-bg)] hover:text-[#1b7a4b] font-medium'
      case 'Absent':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[#b53c37] hover:bg-[var(--danger-bg)] hover:text-[#b53c37] font-medium'
      case 'Exempt':
        return 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-slate-500 hover:bg-slate-100 hover:text-slate-700 font-medium'
    }
  }

  const statusPill = (row: Student) => {
    const label = row.status ? (isExemptStatus(row.status) ? 'Exempt' : row.status) : 'Not marked yet'
    const dot = !row.status
      ? 'bg-slate-300'
      : row.status === 'Present'
        ? 'bg-emerald-600'
        : row.status === 'Absent'
          ? 'bg-rose-600'
          : 'bg-slate-500'
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
        <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
        {label}
      </span>
    )
  }

  const savingBadge = (row: Student) =>
    saving.includes(row.registerId) && (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium">
        <span className="w-2.5 h-2.5 rounded-full border-2 border-slate-500 border-t-transparent animate-spin" />
        Saving…
      </span>
    )

  const messageIsError = message.includes('Could not') || message.includes('offline')

  return (
    <div className="mt-6 pt-6 border-t border-slate-200/80 space-y-5">
      {/* Session header: which class, which day, how far along */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg sm:text-xl font-bold text-slate-900">{courseName || 'Course session'}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CalendarDays size={15} className="text-slate-500" aria-hidden="true" />
              {formatIndiaDate(sessionDate, { weekday: true })}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>
              {rows.length} {rows.length === 1 ? 'student' : 'students'}
            </span>
            {categoryName && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>{categoryName}</span>
              </>
            )}
            {duration && duration !== 'null' && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>{duration}</span>
              </>
            )}
          </p>
        </div>

        <div className="w-full lg:w-auto lg:min-w-[280px] lg:max-w-xs space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Marked</span>
            <span className="font-bold text-slate-900">
              {markedCount} of {rows.length} ({completionPct}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
            {rows.length > 0 && (
              <>
                <div
                  style={{ width: `${(presentCount / rows.length) * 100}%` }}
                  className="bg-emerald-600 h-full transition-all duration-300"
                  title={`Present: ${presentCount}`}
                />
                <div
                  style={{ width: `${(absentCount / rows.length) * 100}%` }}
                  className="bg-rose-600 h-full transition-all duration-300"
                  title={`Absent: ${absentCount}`}
                />
                <div
                  style={{ width: `${(exemptCount / rows.length) * 100}%` }}
                  className="bg-slate-400 h-full transition-all duration-300"
                  title={`Exempt: ${exemptCount}`}
                />
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            Present {presentCount} · Absent {absentCount}
            {exemptCount > 0 ? ` · Exempt ${exemptCount}` : ''}
            {rate !== null ? ` · ${rate}% attended` : ''}
          </p>
        </div>
      </div>

      {/* What is left to do */}
      {rows.length > 0 &&
        (unmarkedCount > 0 ? (
          <div
            role="group"
            aria-label="Students not marked"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3"
          >
            <p className="text-sm text-slate-800">
              <strong className="font-bold">
                {unmarkedCount} {unmarkedCount === 1 ? 'student is' : 'students are'} not marked yet.
              </strong>{' '}
              <span className="text-slate-600">They stay out of this day&rsquo;s attendance until you mark them.</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                className="min-h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50 cursor-pointer"
                onClick={() => markRemaining('Present')}
              >
                <UserCheck size={16} aria-hidden="true" />
                Mark remaining present
              </button>
              <button
                type="button"
                className="min-h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border border-rose-300 text-rose-800 bg-white hover:bg-rose-50 cursor-pointer"
                onClick={() => markRemaining('Absent')}
              >
                <UserX size={16} aria-hidden="true" />
                Mark remaining absent
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <p className="text-sm font-semibold text-emerald-900">
              All {rows.length} students are marked for this day.
            </p>
            <Link
              href={`/attendance?tab=marking&date=${sessionDate}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-900 hover:underline"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to your classes
            </Link>
          </div>
        ))}

      {/* Roster controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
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
              className="w-full min-h-10 pl-9 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white shadow-2xs"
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

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
            {(
              [
                ['all', `All (${rows.length})`],
                ['unmarked', `Unmarked (${unmarkedCount})`],
                ['Present', `Present (${presentCount})`],
                ['Absent', `Absent (${absentCount})`],
                ['Exempt', `Exempt (${exemptCount})`],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                aria-pressed={statusFilter === value}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  statusFilter === value
                    ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="min-h-10 py-1.5 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border border-emerald-300 text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
          disabled={rows.length === 0}
          onClick={markAllPresent}
        >
          <UserCheck size={16} className="text-emerald-700" aria-hidden="true" />
          <span>Mark all present</span>
        </button>
      </div>

      {/* Save feedback, with undo and retry */}
      <div className="min-h-6 flex flex-wrap items-center gap-x-3 gap-y-1">
        <p
          role="status"
          aria-live="polite"
          className={`text-xs sm:text-sm font-medium ${messageIsError ? 'text-rose-600' : 'text-slate-600'}`}
        >
          {message}
        </p>
        {undo && (
          <button
            type="button"
            onClick={undoLast}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-900 underline-offset-2 hover:underline cursor-pointer"
          >
            <Undo2 size={14} aria-hidden="true" />
            Undo
          </button>
        )}
        {failed.length > 0 && (
          <button
            type="button"
            onClick={retryFailed}
            className="inline-flex items-center text-xs sm:text-sm font-semibold text-rose-700 underline-offset-2 hover:underline cursor-pointer"
          >
            Retry {failed.length} unsaved
          </button>
        )}
      </div>

      {/* Roster */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center bg-slate-50/60 space-y-2">
          <GraduationCap size={36} className="mx-auto text-slate-400 mb-2" />
          <p className="text-base font-semibold text-slate-800">No students enrolled in this course</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Please select another course or enroll students in this curriculum to view and mark attendance.
          </p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 p-8 text-center bg-slate-50 space-y-3">
          <p className="text-sm text-slate-700 font-medium">
            No students found
            {searchTerm ? (
              <>
                {' '}
                matching <span className="font-semibold text-slate-900">&ldquo;{searchTerm}&rdquo;</span>
              </>
            ) : null}
            {statusFilter !== 'all' && ` with status ${statusFilter}`}
          </p>
          <div className="flex items-center justify-center gap-2">
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Clear search
              </button>
            )}
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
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
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                    {getInitials(row.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/students/${row.registerId}`}
                      className="block font-semibold text-slate-900 text-base leading-snug break-words hover:underline"
                    >
                      {row.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">#{row.registerId}</span>
                      {statusPill(row)}
                      {savingBadge(row)}
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Attendance for ${row.name}`}>
                  {statuses.map((status) => {
                    const isSelected = row.status === status || (status === 'Exempt' && isExemptStatus(row.status))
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
              <UserCheck size={16} className="text-emerald-700" aria-hidden="true" />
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
                    Student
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
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                          {getInitials(row.name)}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/students/${row.registerId}`}
                              className="inline-block max-w-full min-h-6 leading-6 font-semibold text-slate-900 text-sm sm:text-base hover:underline truncate"
                              title={`View profile for ${row.name}`}
                            >
                              {row.name}
                            </Link>
                            <span className="font-mono text-xs text-slate-500">#{row.registerId}</span>
                            {savingBadge(row)}
                          </div>
                          <div className="mt-0.5">{statusPill(row)}</div>
                        </div>
                      </div>
                    </th>

                    {statuses.map((status, statusIndex) => {
                      const isSelected = row.status === status || (status === 'Exempt' && isExemptStatus(row.status))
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

      <p className="keyboard-only-hint text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
        <span>Arrow keys move between students. Press</span>
        <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700">
          P
        </kbd>
        <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700">
          A
        </kbd>
        <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700">
          E
        </kbd>
        <span>for present, absent or exempt. Every change saves automatically.</span>
      </p>
    </div>
  )
}
