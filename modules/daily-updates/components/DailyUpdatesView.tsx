import Link from 'next/link'
import { NotebookPen, Users } from 'lucide-react'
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
  // Today's and yesterday's updates are in the editor; the list shows what came before.
  const earlier = mine.filter((u) => u.workDate < yesterday)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Daily updates</h1>
        <p className="mt-1 text-sm text-[var(--mute)]">
          {isManager
            ? 'What everyone did each day. Post your own, and see, acknowledge and reply to the team’s.'
            : 'Post what you did each day. Your manager reads it and may reply.'}
        </p>
      </div>

      {isManager && (
        <nav aria-label="Daily updates views" className="inline-flex rounded-full bg-[var(--panel)] p-1">
          <TabLink href="/daily-updates" active={view === 'mine'} icon={<NotebookPen size={14} aria-hidden="true" />}>
            My updates
          </TabLink>
          <TabLink
            href="/daily-updates?view=team"
            active={view === 'team'}
            icon={<Users size={14} aria-hidden="true" />}
          >
            Team
          </TabLink>
        </nav>
      )}

      {view === 'team' ? (
        <div className="space-y-4">
          <nav aria-label="Team view" className="inline-flex rounded-full border border-[var(--border)] p-1">
            <TabLink
              href={`/daily-updates?view=team&date=${props.teamDate}`}
              active={props.teamMode === 'day'}
              size="sm"
            >
              Day
            </TabLink>
            <TabLink
              href={`/daily-updates?view=team&mode=week&date=${props.teamDate}`}
              active={props.teamMode === 'week'}
              size="sm"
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
        <>
          <MyDayEditor
            today={{ date: today, label: 'Today', update: find(today), activity: props.activityToday }}
            yesterday={{
              date: yesterday,
              label: 'Yesterday',
              update: find(yesterday),
              activity: props.activityYesterday,
            }}
          />
          {[find(today), find(yesterday)].some(Boolean) && (
            <section aria-labelledby="recent-heading" className="space-y-3">
              <h2 id="recent-heading" className="text-base font-bold text-[var(--text-heading)]">
                Today and yesterday, as posted
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {[find(today), find(yesterday)].map((u) => (u ? <UpdateCard key={u.id} update={u} /> : null))}
              </div>
            </section>
          )}
          <section aria-labelledby="history-heading" className="space-y-3">
            <h2 id="history-heading" className="text-base font-bold text-[var(--text-heading)]">
              Earlier updates
            </h2>
            {earlier.length === 0 ? (
              <p className="text-sm text-[var(--mute)]">Your earlier updates will appear here.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {earlier.map((u) => (
                  <UpdateCard key={u.id} update={u} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function TabLink({
  href,
  active,
  icon,
  size = 'md',
  children,
}: {
  href: string
  active: boolean
  icon?: React.ReactNode
  size?: 'sm' | 'md'
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full ${size === 'sm' ? 'px-3' : 'px-4'} text-xs font-bold transition-colors ${
        active ? 'bg-[var(--g1)] text-white' : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
      style={{ textDecoration: 'none' }}
    >
      {icon}
      {children}
    </Link>
  )
}
