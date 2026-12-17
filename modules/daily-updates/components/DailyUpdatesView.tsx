import Link from 'next/link'
import { CalendarDays, CalendarRange, NotebookPen } from 'lucide-react'
import type { DailyActivity, DailyUpdate, TeamMemberDay, TeamMemberWeek } from '../types'
import { MyDayEditor } from './MyDayEditor'
import { MyWeek } from './MyWeek'
import { TeamDayView } from './TeamDayView'
import { TeamWeekView } from './TeamWeekView'
import { UpdateCard } from './UpdateCard'
import { GlideHighlight } from '@/components/shared/GlideHighlight'

export type DailyUpdatesViewProps = {
  view: 'mine' | 'team'
  isManager: boolean
  currentUserId: string
  today: string
  yesterday: string
  mine: DailyUpdate[]
  activityToday: DailyActivity
  activityYesterday: DailyActivity
  /** Course names offered when filling in a class. */
  courses?: string[]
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
  const tab = view === 'mine' ? 'mine' : props.teamMode

  return (
    <div className="w-full min-w-0 max-w-[1400px] space-y-5 pb-10">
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
        {isManager && (
          <nav
            aria-label="Daily updates views"
            className="glide glide-solid flex w-full rounded-full border border-[var(--border)] bg-[var(--card)] p-1 shadow-xs sm:w-auto"
          >
            <GlideHighlight />
            <TabLink href="/daily-updates" active={tab === 'mine'} icon={<NotebookPen size={15} aria-hidden="true" />}>
              My update
            </TabLink>
            <TabLink
              href={`/daily-updates?view=team&date=${props.teamDate}`}
              active={tab === 'day'}
              icon={<CalendarDays size={15} aria-hidden="true" />}
            >
              Team
            </TabLink>
            <TabLink
              href={`/daily-updates?view=team&mode=week&date=${props.teamDate}`}
              active={tab === 'week'}
              icon={<CalendarRange size={15} aria-hidden="true" />}
            >
              Week
            </TabLink>
          </nav>
        )}
      </header>

      {view === 'team' ? (
        props.teamWeek ? (
          <TeamWeekView days={props.weekDays} today={today} members={props.teamWeek} />
        ) : props.team ? (
          <TeamDayView date={props.teamDate} today={today} members={props.team} currentUserId={props.currentUserId} />
        ) : null
      ) : (
        <>
          <MyWeek today={today} updates={mine} />
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <MyDayEditor
              history={mine}
              courses={props.courses}
              today={{ date: today, label: 'Today', update: postedToday, activity: props.activityToday }}
              yesterday={{
                date: yesterday,
                label: 'Yesterday',
                update: find(yesterday),
                activity: props.activityYesterday,
              }}
            />
            <section aria-labelledby="history-heading" className="min-w-0 space-y-3">
              <h2 id="history-heading" className="text-base font-bold text-[var(--text-heading)]">
                Your history
              </h2>
              {mine.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-[var(--border)] p-8 text-center">
                  <NotebookPen size={22} aria-hidden="true" className="mx-auto text-[var(--mute)]" />
                  <p className="mt-2 text-sm text-[var(--mute)]">
                    Your posted updates, and any replies, will appear here.
                  </p>
                </div>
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
        </>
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
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-bold text-[var(--mute)] hover:text-[var(--text)] sm:flex-none sm:px-5"
      style={{ textDecoration: 'none' }}
    >
      {icon}
      {children}
    </Link>
  )
}
