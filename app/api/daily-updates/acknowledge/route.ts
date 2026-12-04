import { z } from 'zod'
import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { acknowledgeDailyUpdate } from '@/modules/daily-updates/service'

const acknowledgeSchema = z.object({ updateId: z.guid() })

export const POST = withApi({ roles: rolesFor('updates', 'manage'), body: acknowledgeSchema }, async ({ body }) => {
  await acknowledgeDailyUpdate(body.updateId)
  return apiResult({ acknowledged: true })
})
