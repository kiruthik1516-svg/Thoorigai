import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDaysIso, formatIndiaDate } from '@/lib/dates'
import { roleLabels } from '@/lib/auth/permissions'
import type { TeamMemberDay } from '../types'
import { UpdateCard } from './UpdateCard'

/** Order: blockers first, then updates waiting to be seen, seen ones, leave, and who has not posted. */
function rank(member: TeamMemberDay): number {
  const u = member.update
  if (!u) return 4
  if (u.status === 'leave') return 3
  if (u.blockers) return 0
  return u.acknowledgedAt ? 2 : 1
}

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
  const missing = members.filter((m) => !m.update)
  const blockers = posted.filter((m) => m.update?.blockers)
  const sorted = [...members].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
  const dayLink = (d: string) => `/daily-updates?view=team&date=${d}`

  return (
    <section aria-labelledby="team-day-heading" className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 id="team-day-heading" className="text-base font-bold text-[var(--text-heading)]">
            {formatIndiaDate(date, { weekday: true })}
          </h2>
          <p className="text-xs text-[var(--mute)]">
            {posted.length} posted · {leave.length} on leave · {missing.length} not posted
            {blockers.length > 0 ? ` · ${blockers.length} with blockers` : ''}
          </p>
        </div>
        <nav aria-label="Choose a day" className="flex items-center gap-2">
          <Link href={dayLink(addDaysIso(date, -1))} className="btn-secondary min-h-11" aria-label="Previous day">
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          {date !== today && (
            <Link href={dayLink(today)} className="btn-secondary min-h-11">
              Today
            </Link>
          )}
          {date < today && (
            <Link href={dayLink(addDaysIso(date, 1))} className="btn-secondary min-h-11" aria-label="Next day">
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </div>

      <ul className="grid gap-4 lg:grid-cols-2" aria-label="Team updates">
        {sorted.map((member) => (
          <li key={member.userId}>
            {member.update ? (
              <UpdateCard
                update={member.update}
                showDate={false}
                canAcknowledge={member.userId !== currentUserId}
                heading={<PersonHeading member={member} />}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-4">
                <PersonHeading member={member} />
                <p className="mt-1 text-sm text-[var(--mute)]">No update posted.</p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function PersonHeading({ member }: { member: TeamMemberDay }) {
  return (
    <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
      {member.name}
      <span className="rounded-full bg-[var(--panel)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mute)]">
        {roleLabels[member.role]}
      </span>
    </h3>
  )
}
