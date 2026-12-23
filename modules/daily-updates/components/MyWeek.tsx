import { CalendarOff, Check, Minus, Palmtree, PencilLine } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import { NO_WORKING_CALENDAR, leaveOn, offDayLabel, offDayOn, type WorkingCalendar } from '@/modules/calendar/working'
import { workingWeek } from '../days'
import type { DailyUpdate } from '../types'
import { CARD } from './styles'

type State = 'posted' | 'leave' | 'off' | 'today' | 'missed' | 'ahead'

const STATES: Record<State, { label: string; tile: string; icon: React.ReactNode }> = {
  posted: { label: 'Posted', tile: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: <Check size={14} /> },
  leave: { label: 'Leave', tile: 'border-sky-200 bg-sky-50 text-sky-800', icon: <Palmtree size={14} /> },
  // The label is replaced by the kind of day off ("Holiday", "Office closed").
  off: {
    label: 'Day off',
    tile: 'border-[var(--border)] bg-[var(--panel)] text-[var(--mute)]',
    icon: <CalendarOff size={14} />,
  },
  today: { label: 'To post', tile: 'border-amber-300 bg-amber-50 text-amber-800', icon: <PencilLine size={14} /> },
  missed: {
    label: 'Missed',
    tile: 'border-dashed border-[var(--border)] text-[var(--mute)]',
    icon: <Minus size={14} />,
  },
  ahead: { label: 'Ahead', tile: 'border-[var(--border)] text-[var(--mute)]', icon: null },
}

/**
 * Your own Monday to Saturday: which days are in, and which are still open. A holiday or closure, and a day the
 * calendar has you on leave, is not a day you owe an update for.
 */
export function MyWeek({
  today,
  updates,
  userId,
  working = NO_WORKING_CALENDAR,
}: {
  today: string
  updates: DailyUpdate[]
  /** Whose week this is, to find their leave on the calendar. */
  userId: string
  working?: WorkingCalendar
}) {
  const byDate = new Map(updates.map((u) => [u.workDate, u]))
  const days = workingWeek(today)
  const awayOn = (day: string) => leaveOn(working, day).includes(userId)
  const owed = (day: string) => day <= today && !offDayOn(working, day) && !awayOn(day)
  const due = days.filter(owed)
  const done = due.filter((day) => byDate.has(day)).length

  const stateOf = (day: string): State => {
    const update = byDate.get(day)
    if (update) return update.status === 'leave' ? 'leave' : 'posted'
    if (awayOn(day)) return 'leave'
    if (offDayOn(working, day)) return 'off'
    if (day > today) return 'ahead'
    return day === today ? 'today' : 'missed'
  }

  return (
    <section aria-labelledby="my-week-heading" className={`${CARD} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="my-week-heading" className="text-base font-bold text-[var(--text-heading)]">
          This week
        </h2>
        <p className="text-xs font-semibold text-[var(--mute)]">
          {done} of {due.length} {due.length === 1 ? 'day' : 'days'} in
        </p>
      </div>
      <ol className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {days.map((day) => {
          const kind = stateOf(day)
          const state = STATES[kind]
          const off = kind === 'off' ? offDayOn(working, day) : null
          // "Mon, 14 Dec 2026" → "Mon 14"
          const [weekday, date] = formatIndiaDate(day, { weekday: true }).split(/,? /)
          return (
            <li
              key={day}
              aria-current={day === today ? 'date' : undefined}
              title={off?.title ?? undefined}
              className={`rounded-2xl border px-3 py-2.5 ${state.tile} ${
                day === today ? 'ring-2 ring-[var(--g1)] ring-offset-1 ring-offset-transparent' : ''
              }`}
            >
              <span className="block text-sm font-extrabold">
                {weekday} {date}
              </span>
              <span className="mt-1 flex items-center gap-1 text-xs font-semibold">
                <span aria-hidden="true">{state.icon}</span>
                {off ? offDayLabel(off) : state.label}
                {off?.title && <span className="sr-only">: {off.title}</span>}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
