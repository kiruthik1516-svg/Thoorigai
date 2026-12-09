'use client'

import { Check, Pin, PinOff } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import type { CourseProgress } from '@/modules/attendance/service'

export type TodayCourse = {
  id: string
  name: string
  categoryName?: string | null
  duration?: string | null
  pinned: boolean
  assigned: boolean
}

type DayState = 'empty' | 'not-started' | 'in-progress' | 'done'

export function dayState(progress: Pick<CourseProgress, 'enrolled' | 'marked'> | undefined): DayState {
  if (!progress || progress.enrolled === 0) return 'empty'
  if (progress.marked === 0) return 'not-started'
  return progress.marked >= progress.enrolled ? 'done' : 'in-progress'
}

const STATE_LABEL: Record<DayState, string> = {
  empty: 'No students',
  'not-started': 'Not started',
  'in-progress': 'In progress',
  done: 'Done',
}

/** Your classes for the chosen day, with how far each one is, so what is left is clear before opening anything. */
export function AttendanceToday({
  courses,
  progress,
  date,
  isToday,
  pinBusy,
  pinError,
  onOpen,
  onTogglePin,
}: {
  courses: TodayCourse[]
  progress: Record<string, CourseProgress>
  date: string
  isToday: boolean
  pinBusy: boolean
  pinError: string | null
  onOpen: (courseId: string) => void
  onTogglePin: (courseId: string, pin: boolean) => void
}) {
  const withStudents = courses.filter((c) => dayState(progress[c.id]) !== 'empty')
  const done = withStudents.filter((c) => dayState(progress[c.id]) === 'done').length
  const dayLabel = isToday ? 'today' : formatIndiaDate(date, { weekday: true })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900">Your classes</h3>
        {withStudents.length > 0 && (
          <p className="text-sm text-slate-600" aria-live="polite">
            {done === withStudents.length
              ? `All ${withStudents.length} marked for ${dayLabel}.`
              : `${done} of ${withStudents.length} marked for ${dayLabel}.`}
          </p>
        )}
      </div>
      {pinError && (
        <p role="alert" className="text-xs font-semibold text-rose-700">
          {pinError}
        </p>
      )}
      {courses.length > 0 ? (
        <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)]">
          {courses.map((c) => {
            const p = progress[c.id]
            const state = dayState(p)
            const pct = p && p.enrolled > 0 ? Math.min(100, Math.round((p.marked / p.enrolled) * 100)) : 0
            return (
              <li
                key={c.id}
                className="flex flex-col gap-3 p-4 sm:grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_auto] sm:items-center sm:gap-5"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{c.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {c.pinned ? 'Pinned' : 'Assigned'}
                    {c.duration && c.duration !== 'null' ? ` · ${c.duration}` : ''}
                    {c.categoryName ? ` · ${c.categoryName}` : ''}
                  </p>
                </div>

                <div className="min-w-0 flex-1">
                  {state === 'empty' ? (
                    <p className="text-xs text-slate-500">No students enrolled yet.</p>
                  ) : (
                    <>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${state === 'done' ? 'bg-emerald-600' : 'bg-amber-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {p.marked} of {p.enrolled} marked
                        {p.marked > 0 ? ` · ${p.present} present · ${p.absent} absent` : ''}
                        {p.exempt > 0 ? ` · ${p.exempt} exempt` : ''}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:justify-end">
                  <span
                    className={`inline-flex min-w-[5.5rem] items-center gap-1 text-xs font-semibold ${
                      state === 'done'
                        ? 'text-emerald-700'
                        : state === 'in-progress'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {state === 'done' && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                    {STATE_LABEL[state]}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpen(c.id)}
                    className="btn-secondary min-h-10 min-w-[5.5rem] px-3.5 text-xs font-semibold cursor-pointer"
                  >
                    {state === 'done' ? 'Review' : state === 'in-progress' ? 'Continue' : 'Mark'}
                    <span className="sr-only"> {c.name}</span>
                  </button>
                  <button
                    type="button"
                    disabled={pinBusy}
                    onClick={() => onTogglePin(c.id, !c.pinned)}
                    aria-label={c.pinned ? `Unpin ${c.name}` : `Pin ${c.name}`}
                    aria-pressed={c.pinned}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60 cursor-pointer"
                  >
                    {c.pinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">
          You have no assigned or pinned courses yet. Choose a course above, then pin it to keep it here.
        </p>
      )}
    </div>
  )
}
