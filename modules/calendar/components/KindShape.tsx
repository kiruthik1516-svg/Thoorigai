import { KINDS } from '../kinds'
import type { CalendarItemKind } from '../types'

/** The little shape that marks a kind (diamond, square, circle, triangle). Colour is never the only signal. */
export function KindShape({
  kind,
  size = 10,
  className = '',
  dotClass,
}: {
  kind: CalendarItemKind
  size?: number
  className?: string
  /** Another colour for the shape, for tiles that are not a kind of entry. */
  dotClass?: string
}) {
  const style = KINDS[kind]
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${dotClass ?? style.dot} ${className}`}
      style={{ width: size, height: size, clipPath: style.clip }}
    />
  )
}
