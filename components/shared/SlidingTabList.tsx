'use client'

import type { CSSProperties, ReactNode } from 'react'
import { pillClass, pillStyle, useSlidingPill, type SlidingPill } from '@/lib/hooks/useSlidingPill'

type Fill = 'gradient' | 'solid'

const FILLS: Record<Fill, string> = {
  gradient: 'linear-gradient(135deg, var(--g1), var(--g1b))',
  solid: 'var(--g1)',
}

/**
 * A row of choices (tabs, or buttons with `aria-pressed`) whose chosen one is marked by a single green highlight
 * that glides between them. The choices are the children (a function, so each can know whether the highlight is
 * placed yet) and must carry `aria-selected` or `aria-pressed`; give them `pillFill(...)` or `tabState(...)`.
 * Choices should have no background of their own, or they would hide the highlight.
 */
export function SlidingTabList({
  value,
  className = '',
  role = 'tablist',
  fill = 'gradient',
  children,
  ...aria
}: {
  value: string
  className?: string
  role?: 'tablist' | 'group'
  fill?: Fill
  'aria-label': string
  children: (pill: SlidingPill) => ReactNode
}) {
  const { ref, pill } = useSlidingPill<HTMLDivElement>(value)
  return (
    <div ref={ref} role={role} className={`relative ${className}`} {...aria}>
      <span aria-hidden="true" className={pillClass(pill, fill === 'gradient')} style={pillStyle(pill)} />
      {children(pill)}
    </div>
  )
}

/**
 * The part of a choice's look that depends on being chosen: white text on the highlight. Until the highlight is
 * placed (the server render and first frame) the chosen choice paints its own fill so nothing flashes.
 */
export function pillFill(
  active: boolean,
  pill: SlidingPill,
  fill: Fill = 'gradient',
): { className: string; style: CSSProperties | undefined } {
  return {
    className: `relative transition-colors active:scale-[0.97] ${
      active ? `text-white ${pill.measured ? '' : 'shadow-md'}` : ''
    }`,
    style: active && !pill.measured ? { background: FILLS[fill] } : undefined,
  }
}

/** `pillFill` plus the usual muted text for the choices that are not chosen. */
export function tabState(active: boolean, pill: SlidingPill, fill: Fill = 'gradient') {
  const state = pillFill(active, pill, fill)
  return active ? state : { ...state, className: `${state.className} text-[var(--mute)] hover:text-[var(--text)]` }
}
