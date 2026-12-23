import Link from 'next/link'
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { longDay, rangeText, shortDay } from '../format'
import { KINDS } from '../kinds'
import type { DayStatus } from '../off-days'
import type { CalendarItem } from '../types'
import { KindShape } from './KindShape'

const PANEL = 'rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-xs sm:p-5'

function statusLine(status: DayStatus): { text: string; tone: string } {
  switch (status.state) {
    case 'holiday':
      return { text: `Holiday · ${status.event.title}`, tone: KINDS.holiday.chip }
    case 'closed':
      return { text: `Office closed · ${status.event.title}`, tone: KINDS.closed.chip }
    case 'half-day':
      return { text: `Half day · ${status.event.title}`, tone: KINDS.closed.chip }
    case 'weekly-off':
      return { text: 'Weekly off', tone: KINDS.closed.chip }
    default:
      return { text: 'Working day', tone: 'bg-emerald-100 text-emerald-800 border-emerald-100' }
  }
}

/** What is on the selected day, whether the team works, and (for admins and moderators) the buttons to change it. */
export function DayPanel({
  date,
  today,
  items,
  status,
  canEdit,
  updatesHref,
  onAdd,
  onEdit,
  onDelete,
}: {
  date: string
  today: string
  /** Everything on this day, whatever the layer buttons show. */
  items: CalendarItem[]
  status: DayStatus
  canEdit: boolean
  /** Where this day's daily updates are read; null when there is nothing to read (a coming day, a day off). */
  updatesHref: string | null
  onAdd: () => void
  onEdit: (item: CalendarItem) => void
  onDelete: (item: CalendarItem) => void
}) {
  const line = statusLine(status)
  return (
    <section aria-labelledby="day-panel-title" className={`${PANEL} flex flex-col gap-4`}>
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--mute)]">
          {date === today ? 'Today' : 'Selected day'}
        </p>
        <h2 id="day-panel-title" className="mt-1 text-xl font-extrabold text-[var(--text-heading)]">
          {longDay(date)}
        </h2>
        <span className={`mt-2 inline-block rounded-full border px-2.5 py-1 text-[12.5px] font-bold ${line.tone}`}>
          {line.text}
        </span>
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-extrabold text-[var(--text-heading)]">On this day</h3>
        {items.length === 0 ? (
          <p className="text-[13px] text-[var(--mute)]">Nothing scheduled.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <li
                key={item.key}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${KINDS[item.kind].chip}`}
              >
                <KindShape kind={item.kind} className="mt-1" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[13.5px] font-bold">{item.title}</span>
                  <span className="text-[12.5px] font-medium">
                    {item.detail}
                    {rangeText(item) ? ` · ${rangeText(item)}` : ''}
                  </span>
                  {item.note && <span className="text-[12.5px]">{item.note}</span>}
                </span>
                {canEdit && item.eventId && (
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-black/10"
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-black/10"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {updatesHref && (
        <div className="border-t border-[var(--border)] pt-3.5">
          <h3 className="mb-1 text-[13px] font-extrabold text-[var(--text-heading)]">Daily updates</h3>
          <Link
            href={updatesHref}
            className="inline-flex min-h-9 items-center gap-1.5 text-[13.5px] font-bold text-[var(--g1)]"
            style={{ textDecoration: 'none' }}
          >
            Open {date === today ? 'today' : shortDay(date)} in Daily updates{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {canEdit && (
        <button type="button" onClick={onAdd} className="btn-secondary min-h-11 w-full justify-center">
          <Plus size={15} aria-hidden="true" /> Add to this day
        </button>
      )}
    </section>
  )
}

/**
 * The next few things from today on. On a wide screen it takes the rest of the side column and, if the list is
 * longer than the room, scrolls inside its own card (a focusable region, so the keyboard can scroll it). On a very
 * short screen it gives way to the selected day.
 */
export function ComingUp({ items, today }: { items: CalendarItem[]; today: string }) {
  return (
    <section
      aria-labelledby="coming-up-title"
      className={`${PANEL} flex min-h-44 flex-1 flex-col xl:[@media(max-height:780px)]:hidden`}
    >
      <h2 id="coming-up-title" className="mb-2.5 text-[15px] font-extrabold text-[var(--text-heading)]">
        Coming up
      </h2>
      {items.length === 0 ? (
        <p className="text-[13px] text-[var(--mute)]">Nothing coming up.</p>
      ) : (
        <div role="region" aria-label="Coming up entries" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto">
          <ul className="flex flex-col gap-2.5">
            {items.map((item) => {
              const from = item.start < today ? today : item.start
              return (
                <li key={item.key} className="flex items-center gap-3">
                  <span className="w-11 shrink-0 rounded-xl bg-[var(--panel)] py-1.5 text-center">
                    <span className="block text-[10.5px] font-bold uppercase text-[var(--mute)]">
                      {shortDay(from).split(' ')[1]}
                    </span>
                    <span className="block text-[17px] font-extrabold leading-tight">{Number(from.slice(8))}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold">{item.title}</span>
                    <span className="flex items-center gap-1.5 text-[12.5px] text-[var(--mute)]">
                      <KindShape kind={item.kind} size={8} />
                      <span className="truncate">
                        {KINDS[item.kind].label}
                        {rangeText(item) ? ` · ${rangeText(item)}` : ''}
                      </span>
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
