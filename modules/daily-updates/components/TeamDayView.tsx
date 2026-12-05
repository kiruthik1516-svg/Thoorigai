'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { addDaysIso, formatIndiaDate } from '@/lib/dates'
import type { TeamMemberDay } from '../types'
import { UpdateCard } from './UpdateCard'
import { Avatar, PersonHeading, RoleBadge } from './PersonHeading'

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
}: {
  date: string
  today: string
  members: TeamMemberDay[]
  currentUserId: string
}) {
  const posted = members.filter((m) => m.update?.status === 'posted')
  const leave = members.filter((m) => m.update?.status === 'leave')
  const missing = [...members.filter((m) => !m.update)].sort((a, b) => a.name.localeCompare(b.name))
  const blockers = posted.filter((m) => m.update?.blockers)
  const [filter, setFilter] = useState<Filter>('all')
  // Who has not posted is a short strip, open when nobody has posted anything yet.
  const [waitingOpen, setWaitingOpen] = useState(posted.length + leave.length === 0)

  const cards = [...(filter === 'leave' ? [] : posted), ...(filter === 'posted' ? [] : leave)].sort(byRankThenName)
  const showCards = filter !== 'missing'
  const showWaiting = (filter === 'all' || filter === 'missing') && missing.length > 0
  const waitingExpanded = filter === 'missing' || waitingOpen

  const pills: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: members.length },
    { key: 'posted', label: 'Posted', count: posted.length },
    { key: 'leave', label: 'On leave', count: leave.length },
    { key: 'missing', label: 'Not posted', count: missing.length },
  ]

  return (
    <section aria-labelledby="team-day-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="team-day-heading" className="text-lg font-bold text-[var(--text-heading)]">
            {formatIndiaDate(date, { weekday: true })}
          </h2>
          <p className="text-xs text-[var(--mute)]">
            {posted.length} posted · {leave.length} on leave · {missing.length} not posted
            {blockers.length > 0 ? ` · ${blockers.length} with blockers` : ''}
          </p>
        </div>
        <DayPicker date={date} today={today} />
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {pills.map((pill) => (
          <button
            key={pill.key}
            type="button"
            aria-pressed={filter === pill.key}
            aria-label={`${pill.label} (${pill.count})`}
            onClick={() => setFilter(pill.key)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${
              filter === pill.key
                ? 'border-[var(--g1)] bg-[var(--g1)] text-white'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--mute)] hover:border-[var(--g5)] hover:text-[var(--text)]'
            }`}
          >
            {pill.label}
            <span
              className={`rounded-full px-1.5 text-[10px] ${filter === pill.key ? 'bg-white/20' : 'bg-[var(--panel)]'}`}
            >
              {pill.count}
            </span>
          </button>
        ))}
        {blockers.length > 0 && (
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-800">
            <AlertTriangle size={13} aria-hidden="true" /> {blockers.length} need help
          </span>
        )}
      </div>

      {showWaiting && (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)]">
          <button
            type="button"
            aria-expanded={waitingExpanded}
            aria-controls="team-waiting-list"
            onClick={() => setWaitingOpen((open) => !open)}
            disabled={filter === 'missing'}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left text-sm font-semibold text-[var(--text-heading)]"
          >
            <span className="flex items-center gap-2">
              <Clock size={15} className="text-[var(--mute)]" aria-hidden="true" />
              Waiting on {missing.length} {missing.length === 1 ? 'member' : 'members'}
            </span>
            {filter !== 'missing' && (
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={`text-[var(--mute)] transition-transform ${waitingExpanded ? 'rotate-180' : ''}`}
              />
            )}
          </button>
          {waitingExpanded && (
            <ul id="team-waiting-list" aria-label="Not posted" className="flex flex-wrap gap-2 px-4 pb-4">
              {missing.map((member) => (
                <li
                  key={member.userId}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] py-1 pl-1 pr-3 text-xs font-semibold text-[var(--text)]"
                >
                  <Avatar name={member.name} size="sm" />
                  {member.name}
                  <RoleBadge role={member.role} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showCards &&
        (cards.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--mute)]">
            {filter === 'leave' ? 'Nobody is on leave this day.' : 'No updates posted for this day yet.'}
          </p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2" aria-label="Team updates">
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
