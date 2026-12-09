import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { GoogleApiError, GoogleReconnectError } from '@/modules/integrations/google/errors'
import { checkGoogleConnection } from '@/modules/integrations/google/service'

/** Test the saved login against Drive. Always answers 200; `ok` says whether Google accepted it. */
export const POST = withApi({ roles: rolesFor('integrations', 'manage') }, async () => {
  try {
    const result = await checkGoogleConnection()
    return apiResult({ ok: true as const, email: result.email, storage: result.storage })
  } catch (error) {
    if (error instanceof GoogleReconnectError)
      return apiResult({ ok: false as const, reconnect: true, message: error.message })
    if (error instanceof GoogleApiError)
      return apiResult({ ok: false as const, reconnect: false, message: error.message })
    throw error
  }
})
