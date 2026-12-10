import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { recordMfaEvent } from '@/lib/auth/mfa-audit'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'
import { ConflictError, InternalError, NotFoundError } from '@/lib/http/errors'
import { logger } from '@/lib/logger'

const bodySchema = z.object({ userId: z.guid() })

/**
 * Admin action for a lost or replaced phone: removes the account's authenticator app, so its owner
 * sets up a new one at their next sign-in.
 */
export const POST = withApi(
  {
    roles: rolesFor('users', 'delete'),
    body: bodySchema,
    recentMfa: true,
    userRateLimit: { limit: 5, window: '1 m' },
  },
  async ({ body, user, requestId }) => {
    if (body.userId === user!.id) throw new ConflictError('Ask another admin to reset your authenticator.')

    const adminClient = getSupabaseAdminClient(requestId, user!.id)
    const { data, error } = await adminClient.auth.admin.mfa.listFactors({ userId: body.userId })
    if (error) throw new NotFoundError('User not found.')
    if (!data.factors.length) throw new ConflictError('This account has no authenticator app set up.')

    // This weakens an account until its owner sets up again, so it is refused if it cannot be audited.
    if (!(await recordMfaEvent('mfa_reset', { userId: body.userId, actorId: user!.id, requestId }))) {
      throw new InternalError('The action could not be recorded in the audit log, so nothing was changed.')
    }
    for (const factor of data.factors) {
      const { error: deleteError } = await adminClient.auth.admin.mfa.deleteFactor({
        id: factor.id,
        userId: body.userId,
      })
      if (deleteError) throw new InternalError('The authenticator could not be removed. Try again.')
    }
    logger.warn({ event: 'admin_mfa_reset', requestId, userId: body.userId, actorId: user!.id }, 'MFA reset')
    return { reset: true }
  },
)
