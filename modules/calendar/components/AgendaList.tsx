import { agendaDays } from '../grid'
import { longDay, rangeText, WEEKDAY_SHORT } from '../format'
import { isoWeekday } from '../off-days'
import { KINDS } from '../kinds'
import type { CalendarItem } from '../types'
import { KindShape } from './KindShape'

/** The month as a list of the days that have something on them. The same content as the grid, in reading order. */
export function AgendaList({
  date,
  today,
  items,
  onSelect,
}: {
  date: string
  today: string
  items: CalendarItem[]
  onSelect: (date: string) => void
}) {
  const days = agendaDays(date, items)

  if (days.length === 0) {
    return (
      <p className="border-t border-[var(--cal-line)] px-4 py-12 text-center text-sm text-[var(--mute)]">
        Nothing on the calendar this month.
      </p>
    )
  }

  return (
    <ol className="border-t border-[var(--cal-line)]">
      {days.map(({ day, rows }) => (
        <li key={day} className="flex gap-4 border-b border-[var(--cal-line)] px-4 py-3 last:border-b-0">
          <button
            type="button"
            onClick={() => onSelect(day)}
            aria-label={`Show ${longDay(day)}`}
            className="w-14 shrink-0 cursor-pointer text-center"
          >
            <span className="block text-xs font-bold uppercase text-[var(--mute)]">
              {WEEKDAY_SHORT[isoWeekday(day) - 1]}
            </span>
            <span
              className={`block text-[22px] font-extrabold ${day === today ? 'text-[var(--g1)]' : 'text-[var(--text-heading)]'}`}
            >
              {Number(day.slice(8))}
            </span>
          </button>
          <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
            {rows.map((item) => (
              <li
                key={item.key}
                className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 ${KINDS[item.kind].chip}`}
              >
                <KindShape kind={item.kind} />
                <span className="truncate text-[13.5px] font-bold">{item.title}</span>
                <span className="truncate text-[12.5px] font-medium">
                  {item.detail}
                  {rangeText(item) ? ` · ${rangeText(item)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
