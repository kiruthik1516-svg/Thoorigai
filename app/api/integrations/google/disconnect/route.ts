import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { disconnectGoogle } from '@/modules/integrations/google/service'

/** Forget the connected Google account. Files already in Drive are not touched. */
export const POST = withApi({ roles: rolesFor('integrations', 'manage') }, async ({ user, requestId }) => {
  await disconnectGoogle(user!.id, requestId)
  return apiResult({ disconnected: true })
})
