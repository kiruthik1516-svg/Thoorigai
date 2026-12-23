import { z } from 'zod'
import type { CalendarData } from './types'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const calendarSchema = z.object({
  weeklyOff: z.array(
    z.object({ weekday: z.number().int().min(1).max(7), weeks: z.array(z.number().int()).nullable() }),
  ),
  events: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['holiday', 'closed', 'leave', 'event']),
      title: z.string(),
      startDate: date,
      endDate: date,
      halfDay: z.boolean(),
      closesClasses: z.boolean(),
      userId: z.string().nullable(),
      personName: z.string().nullable(),
      note: z.string(),
    }),
  ),
  leave: z.array(z.object({ userId: z.string(), personName: z.string(), date })),
  batches: z.array(
    z.object({
      kind: z.enum(['start', 'end']),
      date,
      course: z.string(),
      batch: z.string().nullable().optional(),
      students: z.number().int(),
    }),
  ),
})

/** What get_calendar() returned, checked. Throws when the database and the app disagree about the shape. */
export function parseCalendar(raw: unknown): CalendarData {
  const parsed = calendarSchema.parse(raw)
  return { ...parsed, batches: parsed.batches.map((batch) => ({ ...batch, batch: batch.batch ?? null })) }
}
