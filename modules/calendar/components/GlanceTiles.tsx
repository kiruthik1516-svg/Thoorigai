import { inDays, longDay, plural } from '../format'
import type { GlanceTile } from '../items'
import { KindShape } from './KindShape'
import type { CalendarItemKind } from '../types'

const TILE =
  'flex min-w-0 flex-1 basis-56 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 shadow-xs'

function Tile({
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
    <div className={TILE}>
      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
        <KindShape kind={kind} size={14} dotClass={dotClass} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--mute)]">{eyebrow}</p>
        <p className="truncate text-[15px] font-extrabold text-[var(--text-heading)]">{value}</p>
        {/* On a short screen the line under the answer goes, so the calendar keeps the room. */}
        <p className="truncate text-xs text-[var(--mute)] [@media(max-height:800px)]:hidden">{sub}</p>
      </div>
    </div>
  )
}

/** Three answers people open the calendar for: when the next day off is, who is away today, how much work is left. */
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
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {tiles.map((tile) => {
        if (tile.id === 'next-holiday') {
          return (
            <Tile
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
            <Tile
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
          <Tile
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
    </div>
  )
}
