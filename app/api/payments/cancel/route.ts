import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { cancelPaymentSchema } from '@/modules/payments/schema'
import { cancelPayment } from '@/modules/payments/service'
import { forgetCachedCredentials } from '@/lib/verification/invalidate'

/** POST /api/payments/cancel — cancel an invoice (admins only); it stays on record and stops verifying. */
export const POST = withApi(
  { roles: rolesFor('payments', 'update'), body: cancelPaymentSchema, userRateLimit: { limit: 10, window: '1 m' } },
  async ({ body }) => {
    const result = await cancelPayment(body)
    forgetCachedCredentials()
    return apiResult(result)
  },
)
