import { z } from 'zod'
import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { addDailyUpdateReply } from '@/modules/daily-updates/service'

const replySchema = z.object({
  updateId: z.guid(),
  body: z.string().trim().min(1, 'Write a reply.').max(2000),
})

// Managers reply on anyone's update; staff reply on their own (checked by the database).
export const POST = withApi(
  { roles: rolesFor('updates', 'read'), body: replySchema, successStatus: 201 },
  async ({ body }) => {
    await addDailyUpdateReply(body.updateId, body.body)
    return apiResult({ replied: true }, { status: 201 })
  },
)
