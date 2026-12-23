import Link from 'next/link'
import { AlertTriangle, CalendarOff, Check, ChevronLeft, ChevronRight, Palmtree } from 'lucide-react'
import { addDaysIso, formatIndiaDate } from '@/lib/dates'
import { roleLabels } from '@/lib/auth/permissions'
import { NO_WORKING_CALENDAR, leaveOn, offDayLabel, offDayOn, type WorkingCalendar } from '@/modules/calendar/working'
import type { DailyUpdate, TeamMemberWeek } from '../types'
import { Avatar } from './PersonHeading'
import { CARD } from './styles'

type CellState = 'posted' | 'blocker' | 'leave' | 'off' | 'missing' | 'not-yet' | 'future'

const LABELS: Record<CellState, string> = {
  posted: 'Posted',
  blocker: 'Posted, with a blocker',
  leave: 'On leave',
  off: 'Day off',
  missing: 'Not posted',
  'not-yet': 'Not posted yet',
  future: 'Still to come',
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Mon 7" for 2026-12-07. */
function shortDay(isoDate: string): string {
  return `${WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()]} ${Number(isoDate.slice(8, 10))}`
}

function cellState(
  update: DailyUpdate | undefined,
  day: string,
  today: string,
  away: boolean,
  off: boolean,
): CellState {
  if (update?.status === 'leave') return 'leave'
  if (update) return update.blockers ? 'blocker' : 'posted'
  // Nobody owes an update on a day off, or while the calendar has them on leave.
  if (away) return 'leave'
  if (off) return 'off'
  if (day > today) return 'future'
  return day === today ? 'not-yet' : 'missing'
}

/**
 * Monday to Saturday for everyone on the team. Each cell opens that day in the day view. A holiday or closure is
 * marked on its column and nobody is missing on it; a person the calendar has on leave is shown as on leave.
 */
export function TeamWeekView({
  days,
  today,
  members,
  working = NO_WORKING_CALENDAR,
}: {
  /** Monday to Saturday, YYYY-MM-DD. */
  days: string[]
  today: string
  members: TeamMemberWeek[]
  working?: WorkingCalendar
}) {
  const weekLink = (d: string) => `/daily-updates?view=team&mode=week&date=${d}`
  const dayLink = (d: string) => `/daily-updates?view=team&date=${d}`
  const thisWeek = days.includes(today)
  const awayOn = (member: TeamMemberWeek, day: string) => leaveOn(working, day).includes(member.userId)
  // The days a person owes an update: past or today, not a day off, not on leave.
  const owedBy = (member: TeamMemberWeek) =>
    days.filter((day) => day <= today && !offDayOn(working, day) && !awayOn(member, day))

  return (
    <section aria-labelledby="team-week-heading" className="space-y-4">
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`}>
        <div>
          <h2 id="team-week-heading" className="text-base font-bold text-[var(--text-heading)]">
            Week of {formatIndiaDate(days[0], { weekday: true })}
          </h2>
          <p className="text-xs text-[var(--mute)]">Monday to Saturday. Choose a day to read the updates.</p>
        </div>
        <nav aria-label="Choose a week" className="flex items-center gap-2">
          <Link href={weekLink(addDaysIso(days[0], -7))} className="btn-secondary min-h-11" aria-label="Previous week">
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          {!thisWeek && (
            <Link href={weekLink(today)} className="btn-secondary min-h-11">
              This week
            </Link>
          )}
          {addDaysIso(days[0], 7) <= today && (
            <Link href={weekLink(addDaysIso(days[0], 7))} className="btn-secondary min-h-11" aria-label="Next week">
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </div>

      <div role="region" aria-label="Team week table" tabIndex={0} className={`${CARD} overflow-x-auto`}>
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Daily updates for the week, one row per person</caption>
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--mute)]">
              <th scope="col" className="px-4 py-3 font-semibold">
                Person
              </th>
              {days.map((day) => {
                const off = offDayOn(working, day)
                const expected = members.filter((m) => !awayOn(m, day))
                const posted = expected.filter((m) => m.updates[day]).length
                return (
                  <th
                    key={day}
                    scope="col"
                    className={`px-2 py-3 text-center font-semibold ${day === today ? '!bg-[var(--g4)]' : ''}`}
                  >
                    <Link href={dayLink(day)} className="block hover:text-[var(--g1)]">
                      <span className={day === today ? 'font-extrabold text-[var(--text-heading)]' : undefined}>
                        {shortDay(day)}
                      </span>
                      <span
                        title={off?.title ?? undefined}
                        className={`block text-[11px] font-normal normal-case tracking-normal ${
                          day === today ? 'text-[var(--text-heading)]' : ''
                        }`}
                      >
                        {off ? offDayLabel(off) : day > today ? '—' : `${posted} of ${expected.length}`}
                      </span>
                    </Link>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.userId} className="border-b border-[var(--border)] last:border-0">
                <th
                  scope="row"
                  className="!bg-transparent px-4 py-2 text-left !text-sm !font-semibold !normal-case !tracking-normal text-[var(--text-heading)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={member.name} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate">{member.name}</span>
                      <span className="block text-[11px] font-semibold text-[var(--mute)]">
                        {roleLabels[member.role]} · {owedBy(member).filter((day) => member.updates[day]).length} of{' '}
                        {owedBy(member).length}
                      </span>
                    </span>
                  </span>
                </th>
                {days.map((day) => {
                  const off = offDayOn(working, day)
                  const state = cellState(member.updates[day], day, today, awayOn(member, day), off !== null)
                  const label =
                    state === 'off' && off ? `${offDayLabel(off)}${off.title ? `: ${off.title}` : ''}` : LABELS[state]
                  return (
                    <td key={day} className={`px-2 py-2 text-center ${day === today ? 'bg-[var(--g4)]' : ''}`}>
                      {state === 'future' ? (
                        <span className="text-[var(--mute)]">
                          <span aria-hidden="true">·</span>
                          <span className="sr-only">{`${member.name}, ${shortDay(day)}: ${label}`}</span>
                        </span>
                      ) : (
                        <Link
                          href={dayLink(day)}
                          aria-label={`${member.name}, ${shortDay(day)}: ${label}`}
                          title={label}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-[var(--panel)]"
                        >
                          <Cell state={state} />
                        </Link>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label="Key" className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--mute)]">
        {(['posted', 'blocker', 'leave', 'off', 'missing'] as const).map((state) => (
          <li key={state} className="inline-flex items-center gap-2">
            <Cell state={state} />
            {LABELS[state]}
          </li>
        ))}
      </ul>
    </section>
  )
}

const CELL: Record<Exclude<CellState, 'future'>, { tone: string; mark: React.ReactNode }> = {
  posted: { tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', mark: <Check size={16} strokeWidth={3} /> },
  blocker: {
    tone: 'bg-amber-50 text-amber-700 border-amber-300',
    mark: <AlertTriangle size={15} strokeWidth={2.5} />,
  },
  leave: { tone: 'bg-sky-50 text-sky-700 border-sky-200', mark: <Palmtree size={15} /> },
  off: { tone: 'border-[var(--border)] bg-[var(--panel)] text-[var(--mute)]', mark: <CalendarOff size={14} /> },
  missing: { tone: 'border-dashed border-red-300 text-red-600', mark: '–' },
  'not-yet': { tone: 'border-dashed border-[var(--border)] text-[var(--mute)]', mark: '–' },
}

function Cell({ state }: { state: CellState }) {
  if (state === 'future') return null
  const { tone, mark } = CELL[state]
  return (
    <span className={`flex h-9 w-9 items-center justify-center rounded-xl border ${tone}`} aria-hidden="true">
      {mark}
    </span>
  )
}
