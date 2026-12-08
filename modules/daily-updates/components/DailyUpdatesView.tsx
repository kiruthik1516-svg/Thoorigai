import Link from 'next/link'
import { CalendarDays, CalendarRange, NotebookPen, Plus, Users } from 'lucide-react'
import type { DailyActivity, DailyUpdate, TeamMemberDay, TeamMemberWeek } from '../types'
import { MyDayEditor } from './MyDayEditor'
import { TeamDayView } from './TeamDayView'
import { TeamWeekView } from './TeamWeekView'
import { UpdateCard } from './UpdateCard'

export type DailyUpdatesViewProps = {
  view: 'mine' | 'team'
  isManager: boolean
  currentUserId: string
  today: string
  yesterday: string
  mine: DailyUpdate[]
  activityToday: DailyActivity
  activityYesterday: DailyActivity
  teamDate: string
  teamMode: 'day' | 'week'
  team: TeamMemberDay[] | null
  /** Monday to Saturday of the week holding teamDate. */
  weekDays: string[]
  teamWeek: TeamMemberWeek[] | null
}

export function DailyUpdatesView(props: DailyUpdatesViewProps) {
  const { view, isManager, today, yesterday, mine } = props
  const find = (date: string) => mine.find((u) => u.workDate === date) ?? null
  const postedToday = find(today)

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Daily updates</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            {isManager
              ? view === 'team'
                ? 'What everyone did each day. Acknowledge and reply to the team’s updates.'
                : 'Post what you did today. Your updates sit alongside the team’s.'
              : 'Post what you did each day. Your manager reads it and may reply.'}
          </p>
        </div>
        {isManager &&
          (view === 'team' ? (
            <Link href="/daily-updates" className="btn-primary relative min-h-11" style={{ textDecoration: 'none' }}>
              {postedToday ? <NotebookPen size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {postedToday ? 'Edit your update' : 'Post update'}
              {!postedToday && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-amber-400"
                />
              )}
            </Link>
          ) : (
            <Link href="/daily-updates?view=team" className="btn-secondary min-h-11" style={{ textDecoration: 'none' }}>
              <Users size={16} aria-hidden="true" /> Team updates
            </Link>
          ))}
      </header>

      {view === 'team' ? (
        <div className="space-y-5">
          <nav
            aria-label="Team view"
            className="inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-1"
          >
            <TabLink
              href={`/daily-updates?view=team&date=${props.teamDate}`}
              active={props.teamMode === 'day'}
              icon={<CalendarDays size={14} aria-hidden="true" />}
            >
              Day
            </TabLink>
            <TabLink
              href={`/daily-updates?view=team&mode=week&date=${props.teamDate}`}
              active={props.teamMode === 'week'}
              icon={<CalendarRange size={14} aria-hidden="true" />}
            >
              Week
            </TabLink>
          </nav>
          {props.teamWeek ? (
            <TeamWeekView days={props.weekDays} today={today} members={props.teamWeek} />
          ) : props.team ? (
            <TeamDayView date={props.teamDate} today={today} members={props.team} currentUserId={props.currentUserId} />
          ) : null}
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <MyDayEditor
            today={{ date: today, label: 'Today', update: postedToday, activity: props.activityToday }}
            yesterday={{
              date: yesterday,
              label: 'Yesterday',
              update: find(yesterday),
              activity: props.activityYesterday,
            }}
          />
          <section
            aria-labelledby="history-heading"
            className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:pr-1"
          >
            <h2 id="history-heading" className="text-base font-bold text-[var(--text-heading)]">
              Your history
            </h2>
            {mine.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--mute)]">
                Your posted updates, and any replies, will appear here.
              </p>
            ) : (
              <ul className="space-y-3" aria-label="Your history">
                {mine.map((u) => (
                  <li key={u.id}>
                    <UpdateCard update={u} compact />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function TabLink({
  href,
  active,
  icon,
  children,
}: {
  href: string
  active: boolean
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-bold transition-colors ${
        active ? 'bg-[var(--g1)] text-white' : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
      style={{ textDecoration: 'none' }}
    >
      {icon}
      {children}
    </Link>
  )
}
