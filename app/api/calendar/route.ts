import { z } from 'zod'
import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { deleteCalendarEvent, saveCalendarEvent } from '@/modules/calendar/service'

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')

// The database checks the rest (a title of 1 to 80 characters, a real person for leave, a note of up to 500) and
// answers with a message a person can act on, so these limits only keep absurd bodies out.
const entrySchema = z.object({
  kind: z.enum(['holiday', 'closed', 'leave', 'event']),
  title: z.string().max(200).default(''),
  startDate: isoDate,
  endDate: isoDate.nullish(),
  halfDay: z.boolean().default(false),
  closesClasses: z.boolean().default(true),
  userId: z.string().uuid().nullish(),
  note: z.string().max(1000).default(''),
})
const updateSchema = entrySchema.extend({ id: z.string().uuid() })
const removeSchema = z.object({ id: z.string().uuid() })

// Admins and moderators add, change and remove entries; staff only read the calendar (through the page).
export const POST = withApi({ roles: rolesFor('calendar', 'create'), body: entrySchema }, async ({ body }) =>
  apiResult(await saveCalendarEvent(body), { status: 201 }),
)

export const PUT = withApi({ roles: rolesFor('calendar', 'update'), body: updateSchema }, async ({ body }) =>
  apiResult(await saveCalendarEvent(body)),
)

export const DELETE = withApi({ roles: rolesFor('calendar', 'delete'), query: removeSchema }, async ({ query }) => {
  await deleteCalendarEvent(query.id)
  return apiResult({ id: query.id })
})
