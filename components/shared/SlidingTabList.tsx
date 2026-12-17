'use client'

import type { CSSProperties, ReactNode } from 'react'
import { pillClass, pillStyle, useSlidingPill, type SlidingPill } from '@/lib/hooks/useSlidingPill'

const GRADIENT = 'linear-gradient(135deg, var(--g1), var(--g1b))'

/**
 * A tab list whose chosen tab is marked by one green highlight that glides between tabs.
 * The tabs are the children (a function, so each can know whether the highlight is placed yet) and must carry
 * `role="tab"` and `aria-selected`; give them `tabState(...)` for their look.
 */
export function SlidingTabList({
  value,
  className = '',
  children,
  ...aria
}: {
  value: string
  className?: string
  'aria-label': string
  children: (pill: SlidingPill) => ReactNode
}) {
  const { ref, pill } = useSlidingPill<HTMLDivElement>(value)
  return (
    <div ref={ref} role="tablist" className={`relative ${className}`} {...aria}>
      <span aria-hidden="true" className={pillClass(pill, true)} style={pillStyle(pill)} />
      {children(pill)}
    </div>
  )
}

/**
 * Class and style for one tab. The chosen tab is white text on the highlight; until the highlight is placed
 * (the server render and first frame) it paints its own fill so nothing flashes.
 */
export function tabState(active: boolean, pill: SlidingPill): { className: string; style: CSSProperties | undefined } {
  return {
    className: `relative transition-colors active:scale-[0.97] ${
      active ? `text-white ${pill.measured ? '' : 'shadow-md'}` : 'text-[var(--mute)] hover:text-[var(--text)]'
    }`,
    style: active && !pill.measured ? { background: GRADIENT } : undefined,
  }
}
