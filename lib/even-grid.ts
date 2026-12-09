import type { CSSProperties } from 'react'

/**
 * Columns for a grid of `count` cards so the rows come out even, never more
 * than `max` wide. 4 cards with max 3 is 2 x 2 (not 3 + 1); 6 is 3 x 2;
 * 4 with max 4 is a single row.
 */
export function evenColumns(count: number, max: number): number {
  if (count <= 1 || max <= 1) return 1
  const rows = Math.ceil(count / max)
  return Math.min(max, Math.ceil(count / rows))
}

/**
 * CSS variables for an even grid that grows with the screen. Pair with
 * `EVEN_GRID_CLASS` so every breakpoint reads its own column count.
 */
export function evenGridStyle(count: number): CSSProperties {
  return {
    '--cols-sm': evenColumns(count, 2),
    '--cols-xl': evenColumns(count, 3),
    '--cols-2xl': evenColumns(count, 4),
  } as CSSProperties
}

export const EVEN_GRID_CLASS =
  'grid grid-cols-1 sm:grid-cols-[repeat(var(--cols-sm),minmax(0,1fr))] xl:grid-cols-[repeat(var(--cols-xl),minmax(0,1fr))] 2xl:grid-cols-[repeat(var(--cols-2xl),minmax(0,1fr))]'
