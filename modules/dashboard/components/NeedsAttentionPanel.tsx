import Link from 'next/link'
import { ArrowRight, Award, CalendarX, ChevronDown, ChevronRight, IndianRupee, NotebookPen } from 'lucide-react'
import { money } from '@/lib/formatters'
import { formatIndiaDate } from '@/lib/dates'
import type { AttentionItem, AttentionStudent } from '@/modules/dashboard/attention'

/**
 * Work waiting on the admin. Closed it is one slim bar with a chip per item, so the dashboard stays the focus;
 * opened it shows a tile per item with the students (or the team's updates) one tap away.
 * Shows nothing when there is nothing to do. Native <details>: no script, keyboard and screen-reader friendly.
 */
export function NeedsAttentionPanel({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return null
  // The person's own update and today's attendance are both "do this today" jobs, so they share one card
  // and the panel stays at four cards across.
  const myUpdate = items.find((i): i is Extract<AttentionItem, { kind: 'myUpdate' }> => i.kind === 'myUpdate')
  const attendance = items.find((i): i is Extract<AttentionItem, { kind: 'attendance' }> => i.kind === 'attendance')
  return (
    // shrink-0: the page body is a flex column, and an overflow-hidden child would otherwise collapse to its border.
    <section aria-labelledby="needs-attention-heading" className="mb-6 shrink-0">
      <details className="group/panel rounded-[22px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-card)]">
        <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 rounded-[22px] px-4 py-2 [&::-webkit-details-marker]:hidden">
          <h2 id="needs-attention-heading" className="text-sm font-bold text-[var(--text-heading)]">
            Needs attention
          </h2>
          <span className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
            {items.map((item) => (
              <Chip key={item.kind} item={item} />
            ))}
          </span>
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[var(--mute)]">
            <span className="group-open/panel:hidden">Review</span>
            <span className="hidden group-open/panel:inline">Hide</span>
            <ChevronDown size={16} className="transition-transform group-open/panel:rotate-180" aria-hidden="true" />
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] p-4 md:grid-cols-2 xl:grid-cols-4">
          {items.map((item) => {
            if (myUpdate && attendance) {
              if (item.kind === 'attendance') return null
              if (item.kind === 'myUpdate') {
                return (
                  <div
                    key="today"
                    className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
                  >
                    <TileBody {...myUpdateTile(myUpdate)} />
                    <div className="border-t border-[var(--border)] pt-4">
                      <TileBody {...attendanceTile(attendance)} />
                    </div>
                  </div>
                )
              }
            }
            return <AttentionTile key={item.kind} item={item} />
          })}
        </div>
      </details>
    </section>
  )
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
} as const

type Tone = keyof typeof TONES

const KIND_TONE: Record<AttentionItem['kind'], Tone> = {
  myUpdate: 'violet',
  certificates: 'green',
  fees: 'amber',
  attendance: 'blue',
  updates: 'violet',
}

/** The few words that stand for one item while the panel is closed. */
function chipText(item: AttentionItem): string {
  switch (item.kind) {
    case 'myUpdate':
      return item.prompt.kind === 'yesterday' ? 'Your update is missing' : 'Post today’s update'
    case 'certificates':
      return `${item.count} to certify`
    case 'fees':
      return `${money(item.totalBalance)} due`
    case 'attendance':
      return 'No attendance today'
    case 'updates':
      return item.missing.length > 0 ? `${item.missing.length} updates missing` : `${item.unseen} updates to read`
  }
}

function Chip({ item }: { item: AttentionItem }) {
  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${TONES[KIND_TONE[item.kind]]}`}
    >
      {chipText(item)}
    </span>
  )
}

function AttentionTile({ item }: { item: AttentionItem }) {
  switch (item.kind) {
    case 'myUpdate':
      return <Tile {...myUpdateTile(item)} />
    case 'certificates':
      return (
        <Tile
          icon={<Award size={18} />}
          tone="green"
          value={String(item.count)}
          label={`${item.count === 1 ? 'student has' : 'students have'} paid in full but no certificate`}
          detail="Open a student and choose Certificate to issue one."
        >
          <StudentList students={item.students} label="Students waiting for a certificate" />
        </Tile>
      )
    case 'fees':
      return (
        <Tile
          icon={<IndianRupee size={18} />}
          tone="amber"
          value={money(item.totalBalance)}
          label={`still to collect from ${item.count} ${item.count === 1 ? 'student' : 'students'}`}
          detail="Largest balance first."
        >
          <StudentList students={item.students} label="Students with fees due" />
        </Tile>
      )
    case 'attendance':
      return <Tile {...attendanceTile(item)} />
    case 'updates': {
      const missing = item.missing.length
      const day = formatIndiaDate(item.date, { weekday: true })
      const unread = `${item.unseen} posted ${item.unseen === 1 ? 'update is' : 'updates are'} waiting for you to read.`
      return (
        <Tile
          icon={<NotebookPen size={18} />}
          tone="violet"
          value={String(missing > 0 ? missing : item.unseen)}
          label={
            missing > 0
              ? `${missing === 1 ? 'person has' : 'people have'} not posted a daily update for ${day}`
              : `daily ${item.unseen === 1 ? 'update is' : 'updates are'} waiting for you to read`
          }
          detail={missing > 0 ? (item.unseen > 0 ? unread : 'They were reminded at 6 pm.') : `Posted for ${day}.`}
        >
          {missing > 0 && (
            <p className="max-h-24 overflow-y-auto overscroll-contain text-sm text-[var(--text)]">
              {item.missing.join(', ')}
            </p>
          )}
          <TileLink href={`/daily-updates?view=team&date=${item.date}`}>Open the team&rsquo;s updates</TileLink>
        </Tile>
      )
    }
  }
}

type TileProps = {
  icon: React.ReactNode
  tone: Tone
  value: string
  label: string
  detail: string
  children: React.ReactNode
}

function myUpdateTile(item: Extract<AttentionItem, { kind: 'myUpdate' }>): TileProps {
  const yesterday = item.prompt.kind === 'yesterday'
  return {
    icon: <NotebookPen size={18} />,
    tone: 'violet',
    value: 'Your update',
    label: yesterday
      ? `not posted for ${formatIndiaDate(item.prompt.date, { weekday: true })}`
      : 'is due before you finish today',
    detail: yesterday
      ? 'You can still post it today. After that the day is locked.'
      : 'Say what you did today. Your draft is ready from your work in the app.',
    children: <TileLink href="/daily-updates">{yesterday ? 'Post it now' : 'Post today’s update'}</TileLink>,
  }
}

function attendanceTile(item: Extract<AttentionItem, { kind: 'attendance' }>): TileProps {
  return {
    icon: <CalendarX size={18} />,
    tone: 'blue',
    value: 'Not marked',
    label: 'Attendance today',
    detail: item.lastMarkedDate
      ? `Last marked on ${formatIndiaDate(item.lastMarkedDate, { weekday: true })}${
          item.daysSinceLastMarked ? ` (${daysAgo(item.daysSinceLastMarked)})` : ''
        }.`
      : 'Attendance has not been marked yet.',
    children: <TileLink href="/attendance">Mark attendance</TileLink>,
  }
}

function TileLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--g1)] hover:underline"
    >
      {children} <ArrowRight size={14} aria-hidden="true" />
    </Link>
  )
}

function Tile(props: TileProps) {
  return (
    <div className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
      <TileBody {...props} />
    </div>
  )
}

function TileBody({ icon, tone, value, label, detail, children }: TileProps) {
  return (
    <>
      <div className="flex items-start gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${TONES[tone]}`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-xl font-extrabold leading-tight tabular-nums text-[var(--text-heading)]">{value}</p>
          <h3 className="mt-0.5 text-xs font-semibold leading-snug text-[var(--mute)]">{label}</h3>
        </div>
      </div>
      <p className="mt-2 text-xs text-[var(--mute)]">{detail}</p>
      <div className="mt-2">{children}</div>
    </>
  )
}

/** Every student, in a list that scrolls once it is taller than a few rows. */
function StudentList({ students, label }: { students: AttentionStudent[]; label: string }) {
  return (
    <ul aria-label={label} className="max-h-48 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain pr-1">
      {students.map((s) => (
        <StudentRow key={s.registerId} student={s} />
      ))}
    </ul>
  )
}

function StudentRow({ student }: { student: AttentionStudent }) {
  return (
    <li>
      <Link
        href={`/students/${student.registerId}`}
        className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm hover:text-[var(--g1)]"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold text-[var(--text-heading)]">{student.name}</span>
          <span className="block truncate text-xs text-[var(--mute)]">
            TAI-{student.registerId} · {student.course}
          </span>
        </span>
        {student.balance !== undefined ? (
          <span className="shrink-0 tabular-nums text-xs font-bold text-amber-700">{money(student.balance)}</span>
        ) : (
          <ChevronRight size={16} className="shrink-0 text-[var(--mute)]" aria-hidden="true" />
        )}
      </Link>
    </li>
  )
}

function daysAgo(days: number): string {
  return days === 1 ? 'yesterday' : `${days} days ago`
}
