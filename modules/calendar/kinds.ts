import type { CalendarItemKind } from './types'

/**
 * How each kind looks. The palette classes are darkened by app/dark.css, so there is no separate dark set.
 * Colour is never the only signal: every kind has its own shape (diamond, square, circle, triangle) and a word.
 * Holidays are rose, not amber: amber already means "needs action" everywhere else in the app.
 */
export const SHAPES = {
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
  square: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
  circle: 'circle(50%)',
  triangle: 'polygon(50% 0, 100% 100%, 0 100%)',
} as const

export type KindStyle = {
  label: string
  /** Surface and text of a chip, panel row or legend button. */
  chip: string
  /** Colour of the little shape. */
  dot: string
  clip: string
  /** Border of the legend button when it is on. */
  ring: string
}

export const KINDS: Record<CalendarItemKind, KindStyle> = {
  holiday: {
    label: 'Public holiday',
    chip: 'bg-pink-100 text-pink-800 border-pink-100',
    dot: 'bg-pink-700',
    clip: SHAPES.diamond,
    ring: 'border-pink-700',
  },
  closed: {
    label: 'Office closed',
    chip: 'bg-slate-200 text-slate-800 border-slate-200',
    dot: 'bg-slate-700',
    clip: SHAPES.square,
    ring: 'border-slate-700',
  },
  leave: {
    label: 'Leave',
    chip: 'bg-sky-100 text-sky-800 border-sky-100',
    dot: 'bg-sky-700',
    clip: SHAPES.circle,
    ring: 'border-sky-700',
  },
  event: {
    label: 'Event',
    chip: 'bg-violet-100 text-violet-800 border-violet-100',
    dot: 'bg-violet-700',
    clip: SHAPES.triangle,
    ring: 'border-violet-700',
  },
  batch: {
    label: 'Batches',
    chip: 'bg-white text-slate-700 border-slate-400 border-dashed',
    dot: 'bg-slate-500',
    clip: SHAPES.circle,
    ring: 'border-slate-400 border-dashed',
  },
}

/** Legend and sort order: what stops the day first, batches last. */
export const KIND_ORDER: readonly CalendarItemKind[] = ['holiday', 'closed', 'leave', 'event', 'batch']

/** Fixed-date national days that may be filled in with one tap. Dates that move every year are never listed here. */
export const FIXED_DATE_HOLIDAYS = [
  { title: "New Year's Day", month: 1, day: 1 },
  { title: 'Republic Day', month: 1, day: 26 },
  { title: 'Independence Day', month: 8, day: 15 },
  { title: 'Gandhi Jayanti', month: 10, day: 2 },
  { title: 'Christmas', month: 12, day: 25 },
] as const

/** Festivals whose date changes every year: tapping one fills the name only. */
export const MOVING_HOLIDAY_NAMES = ['Pongal', 'Deepavali'] as const
