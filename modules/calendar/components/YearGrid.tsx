import { shortDay } from '../format'
import { yearMonths } from '../grid'
import { MONTH_NAMES } from '../format'
import { dayStatus } from '../off-days'
import type { CalendarEvent, WeeklyOffRule } from '../types'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * The year at a glance: twelve small months with the days off marked. Also the page to print or share as the yearly
 * holiday list. Each month's name opens that month; the days off are listed under it for screen readers.
 */
export function YearGrid({
  year,
  today,
  selected,
  rules,
  events,
  onPickMonth,
}: {
  year: number
  today: string
  selected: string
  rules: readonly WeeklyOffRule[]
  events: readonly CalendarEvent[]
  onPickMonth: (month: number) => void
}) {
  const holidays = events.filter((e) => e.kind === 'holiday' && e.startDate.startsWith(String(year))).length
  const closures = events.filter((e) => e.kind === 'closed' && e.startDate.startsWith(String(year))).length

  return (
    <div className="border-t border-[var(--cal-line)] p-4">
      <p className="text-[13.5px] font-semibold text-[var(--text)]">
        {year}: {holidays} public {holidays === 1 ? 'holiday' : 'holidays'}, {closures} office{' '}
        {closures === 1 ? 'closure' : 'closures'} so far.
      </p>
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4 gap-y-5">
        {yearMonths(year).map(({ month, blanks, days }) => {
          const off = days
            .map((day) => ({ day, status: dayStatus(day, rules, events) }))
            .filter(({ status }) => status.state === 'holiday' || status.state === 'closed')
          return (
            <section key={month} aria-label={MONTH_NAMES[month - 1]}>
              <button
                type="button"
                onClick={() => onPickMonth(month)}
                className="mb-1.5 block w-full cursor-pointer px-0.5 py-1 text-left text-[13.5px] font-extrabold text-[var(--text-heading)] hover:text-[var(--g1)]"
              >
                {MONTH_NAMES[month - 1]}
              </button>
              <div aria-hidden="true" className="grid grid-cols-7 gap-0.5 text-center">
                {LETTERS.map((letter, i) => (
                  <span key={i} className="grid h-6 place-items-center text-[11px] font-bold text-[var(--mute)]">
                    {letter}
                  </span>
                ))}
                {Array.from({ length: blanks }, (_, i) => (
                  <span key={`b${i}`} />
                ))}
                {days.map((day) => {
                  const { state } = dayStatus(day, rules, events)
                  const tone =
                    state === 'holiday'
                      ? 'bg-pink-100 font-extrabold text-pink-800'
                      : state === 'closed'
                        ? 'bg-slate-200 font-extrabold text-slate-800'
                        : state === 'half-day'
                          ? 'bg-[var(--cal-canvas)] font-bold'
                          : state === 'weekly-off'
                            ? 'text-[var(--mute)]'
                            : ''
                  const ring =
                    day === today
                      ? 'ring-2 ring-inset ring-[var(--g1)]'
                      : day === selected
                        ? 'ring-1 ring-inset ring-[var(--g1)]'
                        : ''
                  return (
                    <span
                      key={day}
                      className={`grid h-[26px] place-items-center rounded-md text-[11.5px] ${tone} ${ring}`}
                    >
                      {Number(day.slice(8))}
                    </span>
                  )
                })}
              </div>
              {off.length > 0 && (
                <ul className="sr-only">
                  {off.map(({ day, status }) => (
                    <li key={day}>
                      {shortDay(day)}:{' '}
                      {status.state === 'holiday' || status.state === 'closed' ? status.event.title : ''}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-[var(--mute)]">
        Rose days are public holidays, slate days are office closures, and fainter days are the weekly off.
      </p>
    </div>
  )
}
