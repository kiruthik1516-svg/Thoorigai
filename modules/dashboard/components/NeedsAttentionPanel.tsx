import Link from 'next/link'
import { ArrowRight, Award, CalendarX, ChevronRight, IndianRupee, NotebookPen } from 'lucide-react'
import { money } from '@/lib/formatters'
import { formatIndiaDate } from '@/lib/dates'
import { ATTENTION_PREVIEW, type AttentionItem, type AttentionStudent } from '@/modules/dashboard/attention'

/**
 * Work waiting on the admin, in plain words, with each student (or the team's updates) one tap away.
 * Shows nothing when there is nothing to do.
 */
export function NeedsAttentionPanel({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return null
  return (
    // shrink-0: the page body is a flex column, and an overflow-hidden child would otherwise collapse to its border.
    <section aria-labelledby="needs-attention-heading" className="panel mb-6 shrink-0 overflow-hidden">
      <div className="panel-header">
        <div>
          <h2 id="needs-attention-heading">Needs attention</h2>
          <p className="text-xs text-[var(--mute)] mt-0.5">Work waiting on you, with the students it concerns</p>
        </div>
      </div>
      {/* Columns, not a grid: cards differ a lot in height, and grid rows left big gaps under the short ones. */}
      <div className="columns-1 md:columns-2 xl:columns-3 gap-4 p-4 pt-1">
        {items.map((item) => (
          <div key={item.kind} className="mb-4 break-inside-avoid">
            <AttentionCard item={item} />
          </div>
        ))}
      </div>
    </section>
  )
}

function AttentionCard({ item }: { item: AttentionItem }) {
  switch (item.kind) {
    case 'certificates':
      return (
        <Card
          icon={<Award size={18} />}
          tone="green"
          title={`${item.count} ${item.count === 1 ? 'student has' : 'students have'} paid in full but no certificate`}
          detail="Open a student and choose Certificate to issue one."
        >
          <StudentList students={item.students} label="Students waiting for a certificate" />
        </Card>
      )
    case 'fees':
      return (
        <Card
          icon={<IndianRupee size={18} />}
          tone="amber"
          title={`${money(item.totalBalance)} still to collect from ${item.count} ${item.count === 1 ? 'student' : 'students'}`}
          detail="Largest balance first."
        >
          <StudentList students={item.students} label="Students with fees due" />
        </Card>
      )
    case 'attendance':
      return (
        <Card
          icon={<CalendarX size={18} />}
          tone="blue"
          title="No attendance marked today"
          detail={
            item.lastMarkedDate
              ? `Last marked on ${formatIndiaDate(item.lastMarkedDate, { weekday: true })}${
                  item.daysSinceLastMarked ? ` (${daysAgo(item.daysSinceLastMarked)})` : ''
                }.`
              : 'Attendance has not been marked yet.'
          }
        >
          <Link
            href="/attendance"
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--g1)] hover:underline"
          >
            Mark attendance <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Card>
      )
    case 'updates': {
      const missing = item.missing.length
      const day = formatIndiaDate(item.date, { weekday: true })
      const unread = `${item.unseen} posted ${item.unseen === 1 ? 'update is' : 'updates are'} waiting for you to read.`
      return (
        <Card
          icon={<NotebookPen size={18} />}
          tone="violet"
          title={
            missing > 0
              ? `${missing} ${missing === 1 ? 'person has' : 'people have'} not posted a daily update for ${day}`
              : `${item.unseen} daily ${item.unseen === 1 ? 'update is' : 'updates are'} waiting for you to read`
          }
          detail={missing > 0 ? (item.unseen > 0 ? unread : 'They were reminded at 6 pm.') : `Posted for ${day}.`}
        >
          {missing > 0 && (
            <p className="text-sm text-[var(--text)]">
              {item.missing.slice(0, ATTENTION_PREVIEW).join(', ')}
              {missing > ATTENTION_PREVIEW ? ` and ${missing - ATTENTION_PREVIEW} more` : ''}
            </p>
          )}
          <Link
            href={`/daily-updates?view=team&date=${item.date}`}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--g1)] hover:underline"
          >
            Open the team&rsquo;s updates <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Card>
      )
    }
  }
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
} as const

function Card({
  icon,
  tone,
  title,
  detail,
  children,
}: {
  icon: React.ReactNode
  tone: keyof typeof TONES
  title: string
  detail: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${TONES[tone]}`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold leading-snug text-[var(--text-heading)]">{title}</h3>
          <p className="mt-0.5 text-xs text-[var(--mute)]">{detail}</p>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </div>
  )
}

function StudentList({ students, label }: { students: AttentionStudent[]; label: string }) {
  const first = students.slice(0, ATTENTION_PREVIEW)
  const rest = students.slice(ATTENTION_PREVIEW)
  return (
    <>
      <ul aria-label={label} className="divide-y divide-[var(--border)]">
        {first.map((s) => (
          <StudentRow key={s.registerId} student={s} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden gap-1 text-xs font-semibold text-[var(--g1)] hover:underline">
            <ChevronRight size={14} className="transition-transform group-open:rotate-90" aria-hidden="true" />
            <span className="group-open:hidden">Show {rest.length} more</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <ul aria-label={`${label} (continued)`} className="divide-y divide-[var(--border)]">
            {rest.map((s) => (
              <StudentRow key={s.registerId} student={s} />
            ))}
          </ul>
        </details>
      )}
    </>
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
