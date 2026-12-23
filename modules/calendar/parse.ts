import { z } from 'zod'
import type { ClassClosure } from './closures'
import type { CalendarData } from './types'
import type { WorkingCalendar } from './working'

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

const workingSchema = z.object({
  offDays: z.array(
    z.object({ date, reason: z.enum(['weekly-off', 'holiday', 'closed']), title: z.string().nullable() }),
  ),
  leave: z.array(z.object({ userId: z.string(), date })),
})

/** What get_working_calendar() returned, checked and keyed by date. */
export function parseWorkingCalendar(raw: unknown): WorkingCalendar {
  const parsed = workingSchema.parse(raw)
  const offDays: WorkingCalendar['offDays'] = {}
  for (const day of parsed.offDays) offDays[day.date] = { reason: day.reason, title: day.title }
  const leave: WorkingCalendar['leave'] = {}
  for (const row of parsed.leave) (leave[row.date] ??= []).push(row.userId)
  return { offDays, leave }
}

const closuresSchema = z.array(z.object({ date, title: z.string() }))

/** What get_class_closures() returned, checked. */
export function parseClassClosures(raw: unknown): ClassClosure[] {
  return closuresSchema.parse(raw)
}
