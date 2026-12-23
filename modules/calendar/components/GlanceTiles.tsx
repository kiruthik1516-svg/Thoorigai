import { inDays, longDay, plural } from '../format'
import type { GlanceTile } from '../items'
import { KindShape } from './KindShape'
import type { CalendarItemKind } from '../types'

const PILL =
  'flex min-w-0 max-w-full items-center gap-2 rounded-full border border-[var(--cal-line)] bg-[var(--cal-card)] py-1 pl-1.5 pr-3.5'

function Pill({
  eyebrow,
  value,
  sub,
  kind,
  tone,
  dotClass,
}: {
  eyebrow: string
  value: string
  sub: string
  kind: CalendarItemKind
  tone: string
  dotClass?: string
}) {
  return (
    // The line under the answer is the tooltip (and is read out), so the pill stays one line high.
    <li className={PILL} title={`${eyebrow}: ${value}. ${sub}`}>
      <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${tone}`}>
        <KindShape kind={kind} size={10} dotClass={dotClass} />
      </span>
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-[var(--mute)]">{eyebrow}</span>
      <span className="truncate text-[13px] font-extrabold text-[var(--text-heading)]">{value}</span>
      <span className="sr-only">. {sub}</span>
    </li>
  )
}

/** Three answers people open the calendar for, as compact pills: when the next day off is, who is away today, how much work is left. */
export function GlanceTiles({
  tiles,
  today,
  className = '',
}: {
  tiles: GlanceTile[]
  today: string
  className?: string
}) {
  return (
    // One line where there is room (the long names shorten, and the tooltip has them all); wraps on a narrow page.
    <ul aria-label="At a glance" className={`flex min-w-0 flex-wrap items-center gap-2 2xl:flex-nowrap ${className}`}>
      {tiles.map((tile) => {
        if (tile.id === 'next-holiday') {
          return (
            <Pill
              key={tile.id}
              eyebrow="Next day off"
              kind="holiday"
              tone="bg-pink-100"
              value={tile.title && tile.date ? `${tile.title} · ${inDays(tile.date, today)}` : 'None added'}
              sub={tile.date ? longDay(tile.date) : 'Add this year’s list'}
            />
          )
        }
        if (tile.id === 'out-today') {
          return (
            <Pill
              key={tile.id}
              eyebrow="Out today"
              kind="leave"
              tone="bg-sky-100"
              value={tile.names.length ? tile.names.join(', ') : 'Everyone is in'}
              sub={tile.names.length ? `${tile.names.length} away` : 'Nobody is on leave'}
            />
          )
        }
        return (
          <Pill
            key={tile.id}
            eyebrow="This month"
            kind="batch"
            tone="bg-emerald-100"
            dotClass="bg-emerald-700"
            value={`${plural(tile.left, 'working day')} left`}
            sub="Without weekly offs and holidays"
          />
        )
      })}
    </ul>
  )
}
