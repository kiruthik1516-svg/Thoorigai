import Link from 'next/link'
import { AlertTriangle, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDaysIso, formatIndiaDate } from '@/lib/dates'
import { roleLabels } from '@/lib/auth/permissions'
import type { DailyUpdate, TeamMemberWeek } from '../types'

type CellState = 'posted' | 'blocker' | 'leave' | 'missing' | 'not-yet' | 'future'

const LABELS: Record<CellState, string> = {
  posted: 'Posted',
  blocker: 'Posted, with a blocker',
  leave: 'On leave',
  missing: 'Not posted',
  'not-yet': 'Not posted yet',
  future: 'Still to come',
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Mon 7" for 2026-12-07. */
function shortDay(isoDate: string): string {
  return `${WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()]} ${Number(isoDate.slice(8, 10))}`
}

function cellState(update: DailyUpdate | undefined, day: string, today: string): CellState {
  if (update?.status === 'leave') return 'leave'
  if (update) return update.blockers ? 'blocker' : 'posted'
  if (day > today) return 'future'
  return day === today ? 'not-yet' : 'missing'
}

/** Monday to Saturday for everyone on the team. Each cell opens that day in the day view. */
export function TeamWeekView({
  days,
  today,
  members,
}: {
  /** Monday to Saturday, YYYY-MM-DD. */
  days: string[]
  today: string
  members: TeamMemberWeek[]
}) {
  const weekLink = (d: string) => `/daily-updates?view=team&mode=week&date=${d}`
  const dayLink = (d: string) => `/daily-updates?view=team&date=${d}`
  const thisWeek = days.includes(today)

  return (
    <section aria-labelledby="team-week-heading" className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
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

      <div role="region" aria-label="Team week table" tabIndex={0} className="panel overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Daily updates for the week, one row per person</caption>
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--mute)]">
              <th scope="col" className="px-4 py-3 font-semibold">
                Person
              </th>
              {days.map((day) => {
                const posted = members.filter((m) => m.updates[day]).length
                return (
                  <th key={day} scope="col" className="px-2 py-3 text-center font-semibold">
                    <Link href={dayLink(day)} className="block hover:text-[var(--g1)]">
                      <span className={day === today ? 'text-[var(--g1)]' : undefined}>{shortDay(day)}</span>
                      <span className="block text-[11px] font-normal normal-case tracking-normal">
                        {day > today ? '—' : `${posted} of ${members.length}`}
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
                  <span className="block truncate">{member.name}</span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--mute)]">
                    {roleLabels[member.role]}
                  </span>
                </th>
                {days.map((day) => {
                  const state = cellState(member.updates[day], day, today)
                  return (
                    <td key={day} className="px-2 py-2 text-center">
                      {state === 'future' ? (
                        <span className="text-[var(--mute)]">
                          <span aria-hidden="true">·</span>
                          <span className="sr-only">{`${member.name}, ${shortDay(day)}: ${LABELS[state]}`}</span>
                        </span>
                      ) : (
                        <Link
                          href={dayLink(day)}
                          aria-label={`${member.name}, ${shortDay(day)}: ${LABELS[state]}`}
                          title={LABELS[state]}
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
        {(['posted', 'blocker', 'leave', 'missing'] as const).map((state) => (
          <li key={state} className="inline-flex items-center gap-2">
            <Cell state={state} />
            {LABELS[state]}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Cell({ state }: { state: CellState }) {
  switch (state) {
    case 'posted':
      return (
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
          aria-hidden="true"
        >
          <Check size={15} strokeWidth={3} />
        </span>
      )
    case 'blocker':
      return (
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-50 text-amber-700"
          aria-hidden="true"
        >
          <AlertTriangle size={14} strokeWidth={2.5} />
        </span>
      )
    case 'leave':
      return (
        <span
          className="rounded-full bg-[var(--panel)] px-2 py-0.5 text-[11px] font-bold uppercase text-[var(--mute)]"
          aria-hidden="true"
        >
          Leave
        </span>
      )
    case 'missing':
      return (
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-red-300 text-red-600"
          aria-hidden="true"
        >
          –
        </span>
      )
    case 'not-yet':
      return (
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[var(--mute)]"
          aria-hidden="true"
        >
          –
        </span>
      )
    case 'future':
      return null
  }
}
