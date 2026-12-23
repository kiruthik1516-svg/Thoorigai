'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Palmtree } from 'lucide-react'
import { addDaysIso, formatIndiaDate } from '@/lib/dates'
import { offDayLabel, type OffDay } from '@/modules/calendar/working'
import type { TeamMemberDay } from '../types'
import { UpdateCard } from './UpdateCard'
import { Avatar, PersonHeading, RoleBadge } from './PersonHeading'
import { CARD } from './styles'

type Filter = 'all' | 'posted' | 'leave' | 'missing'

/** Order of the cards: blockers first, then updates waiting to be seen, seen ones, and leave. */
function rank(member: TeamMemberDay): number {
  const u = member.update
  if (!u) return 4
  if (u.status === 'leave') return 3
  if (u.blockers) return 0
  return u.acknowledgedAt ? 2 : 1
}

const byRankThenName = (a: TeamMemberDay, b: TeamMemberDay) => rank(a) - rank(b) || a.name.localeCompare(b.name)

export function TeamDayView({
  date,
  today,
  members,
  currentUserId,
  offDay = null,
  onLeaveIds = [],
}: {
  date: string
  today: string
  members: TeamMemberDay[]
  currentUserId: string
  /** Set when the team does not work this day (a holiday, a closure): nobody is expected to post. */
  offDay?: OffDay | null
  /** The people the calendar has on leave this day; they are not waited on. */
  onLeaveIds?: readonly string[]
}) {
  const posted = members.filter((m) => m.update?.status === 'posted')
  const leave = members.filter((m) => m.update?.status === 'leave')
  // On leave on the calendar, with nothing written: not missing, and no card to show.
  const away = members.filter((m) => !m.update && onLeaveIds.includes(m.userId))
  const missing = offDay
    ? []
    : [...members.filter((m) => !m.update && !onLeaveIds.includes(m.userId))].sort((a, b) =>
        a.name.localeCompare(b.name),
      )
  const onLeaveCount = leave.length + away.length
  const blockers = posted.filter((m) => m.update?.blockers)
  const [filter, setFilter] = useState<Filter>('all')

  const cards = [...(filter === 'leave' ? [] : posted), ...(filter === 'posted' ? [] : leave)].sort(byRankThenName)
  const showCards = filter !== 'missing'
  const showWaiting = filter === 'all' || filter === 'missing'
  const showAway = (filter === 'all' || filter === 'leave') && away.length > 0
  const beside = showCards && showWaiting && cards.length > 0
  const checkedIn = posted.length + onLeaveCount
  const percent = members.length ? Math.round((checkedIn / members.length) * 100) : 0

  const pills: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: members.length },
    { key: 'posted', label: 'Posted', count: posted.length },
    { key: 'leave', label: 'On leave', count: onLeaveCount },
    { key: 'missing', label: 'Not posted', count: missing.length },
  ]

  return (
    <section aria-labelledby="team-day-heading" className="space-y-5">
      <div className={`${CARD} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="team-day-heading" className="text-lg font-extrabold text-[var(--text-heading)]">
              {formatIndiaDate(date, { weekday: true })}
            </h2>
            <p className="text-xs text-[var(--mute)]">
              {offDay && `${offDayLabel(offDay)}${offDay.title ? `: ${offDay.title}` : ''} · `}
              {posted.length} posted · {onLeaveCount} on leave
              {offDay ? '' : ` · ${missing.length} not posted`}
              {blockers.length > 0 ? ` · ${blockers.length} with blockers` : ''}
            </p>
          </div>
          <DayPicker date={date} today={today} />
        </div>

        {offDay ? (
          <p className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2 text-xs font-bold text-[var(--text-heading)]">
            <Clock size={14} aria-hidden="true" className="text-[var(--mute)]" /> A day off for the team. Nobody is
            expected to post an update, and nobody is counted as missing.
          </p>
        ) : (
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label="Team checked in"
              aria-valuenow={checkedIn}
              aria-valuemin={0}
              aria-valuemax={members.length}
              className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--border)]"
            >
              <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <span className="whitespace-nowrap text-xs font-bold text-[var(--text-heading)]">
              {checkedIn} of {members.length} in
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Show">
          {pills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              aria-pressed={filter === pill.key}
              aria-label={`${pill.label} (${pill.count})`}
              onClick={() => setFilter(pill.key)}
              className={`rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                filter === pill.key
                  ? 'border-[var(--g1)] bg-[var(--g1)] text-white'
                  : 'border-[var(--border)] bg-[var(--panel)] text-[var(--text-heading)] hover:border-[var(--g5)]'
              }`}
            >
              <span className="block text-2xl font-extrabold leading-tight">{pill.count}</span>
              <span className="block text-xs font-semibold">{pill.label}</span>
            </button>
          ))}
        </div>
        {showAway && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-800">
            <Palmtree size={14} aria-hidden="true" /> On leave on the calendar:{' '}
            <span className="font-semibold">{away.map((m) => m.name).join(', ')}</span>
          </p>
        )}
        {blockers.length > 0 && (
          <p className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800">
            <AlertTriangle size={14} aria-hidden="true" /> {blockers.length}{' '}
            {blockers.length === 1 ? 'person needs' : 'people need'} help, listed first
          </p>
        )}
      </div>

      <div className={`grid items-start gap-5 ${beside ? 'lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : ''}`}>
        {showCards &&
          (cards.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-[var(--border)] px-6 py-8 text-center">
              <Clock size={22} aria-hidden="true" className="mx-auto text-[var(--mute)]" />
              <p className="mt-2 text-sm text-[var(--mute)]">
                {filter === 'leave'
                  ? away.length > 0
                    ? 'Nobody wrote a leave update. The calendar has the people above on leave.'
                    : 'Nobody is on leave this day.'
                  : offDay
                    ? 'No updates are expected on a day off.'
                    : 'No updates posted for this day yet.'}
              </p>
            </div>
          ) : (
            <ul className="min-w-0 space-y-4" aria-label="Team updates">
              {cards.map((member) => (
                <li key={member.userId}>
                  <UpdateCard
                    update={member.update!}
                    showDate={false}
                    canAcknowledge={member.userId !== currentUserId}
                    heading={<PersonHeading name={member.name} role={member.role} />}
                  />
                </li>
              ))}
            </ul>
          ))}

        {showWaiting && (
          <aside aria-labelledby="team-waiting-heading" className={`${CARD} min-w-0 p-4`}>
            {missing.length === 0 ? (
              <p
                id="team-waiting-heading"
                className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]"
              >
                <CheckCircle2 size={16} aria-hidden="true" className="text-emerald-600" />{' '}
                {offDay ? 'Nobody is expected to post today' : 'Everyone has checked in'}
              </p>
            ) : (
              <>
                <h3
                  id="team-waiting-heading"
                  className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]"
                >
                  <Clock size={15} aria-hidden="true" className="text-[var(--mute)]" />
                  Waiting on {missing.length} {missing.length === 1 ? 'member' : 'members'}
                </h3>
                <ul
                  aria-label="Not posted"
                  className={`mt-2 grid ${beside ? '' : 'sm:grid-cols-2 sm:gap-x-6 xl:grid-cols-3'}`}
                >
                  {missing.map((member) => (
                    <li
                      key={member.userId}
                      className="flex min-w-0 items-center gap-2.5 border-b border-[var(--border)] py-2"
                    >
                      <Avatar name={member.name} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text)]">
                        {member.name}
                      </span>
                      <RoleBadge role={member.role} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  )
}

/** Previous day, Today and next day in one control; there is no next day after today. */
function DayPicker({ date, today }: { date: string; today: string }) {
  const dayLink = (d: string) => `/daily-updates?view=team&date=${d}`
  const step = 'grid min-h-11 min-w-11 place-items-center rounded-full transition-colors'
  return (
    <nav
      aria-label="Choose a day"
      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--card)] p-1"
    >
      <Link
        href={dayLink(addDaysIso(date, -1))}
        aria-label="Previous day"
        className={`${step} text-[var(--text)] hover:bg-[var(--panel)]`}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </Link>
      <Link
        href={dayLink(today)}
        aria-current={date === today ? 'date' : undefined}
        className={`inline-flex min-h-9 items-center rounded-full px-4 text-xs font-bold transition-colors ${
          date === today ? 'bg-[var(--g1)] text-white' : 'text-[var(--g1)] hover:bg-[var(--g4)]'
        }`}
        style={{ textDecoration: 'none' }}
      >
        Today
      </Link>
      {date < today ? (
        <Link
          href={dayLink(addDaysIso(date, 1))}
          aria-label="Next day"
          className={`${step} text-[var(--text)] hover:bg-[var(--panel)]`}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" className={`${step} text-[var(--mute)] opacity-40`}>
          <ChevronRight size={16} />
        </span>
      )}
    </nav>
  )
}
