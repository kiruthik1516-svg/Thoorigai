import { z } from 'zod'
import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { saveDailyUpdate } from '@/modules/daily-updates/service'

const saveSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.'),
  status: z.enum(['posted', 'leave']),
  done: z.string().max(4000).default(''),
  nextPlan: z.string().max(2000).default(''),
  blockers: z.string().max(2000).default(''),
})

// Creates or edits the caller's own update; the database enforces the day-and-the-day-after window.
export const POST = withApi({ roles: rolesFor('updates', 'create'), body: saveSchema }, async ({ body }) =>
  apiResult(await saveDailyUpdate(body)),
)
