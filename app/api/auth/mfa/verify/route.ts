import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { activeRoles } from '@/lib/auth/permissions'
import { recordMfaEvent } from '@/lib/auth/mfa-audit'
import { AppError, NotFoundError, RateLimitError, ValidationError } from '@/lib/http/errors'
import { rateLimit } from '@/lib/security/rate-limit'
import { logger } from '@/lib/logger'

const bodySchema = z.object({
  factorId: z.guid(),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
})

/** Checks a code from the authenticator app and upgrades the session. Also completes first-time setup. */
export const POST = withApi(
  { roles: activeRoles, body: bodySchema, allowWithoutMfa: true },
  async ({ body, user, supabase, requestId }) => {
    const factor = user!.factors?.find((f) => f.id === body.factorId)
    if (!factor) throw new NotFoundError('Reload the page and start again.')

    // Six digits can be guessed, so this limit must not weaken when the shared limiter is down.
    let limit
    try {
      limit = await rateLimit(`mfa:${user!.id}`, 10, '15 m', { failClosed: true })
    } catch {
      throw new AppError('Service temporarily unavailable.', 503, 'INTERNAL_ERROR')
    }
    if (!limit.success) {
      throw new RateLimitError('Too many attempts. Wait a few minutes and try again.', limit.retryAfterSeconds)
    }

    const { error } = await supabase!.auth.mfa.challengeAndVerify(body)
    if (error) {
      logger.warn({ event: 'mfa_verify_failed', requestId, userId: user!.id, code: error.code }, 'MFA code rejected')
      throw new ValidationError('That code did not work. Enter the newest code shown in your authenticator app.')
    }

    if (factor.status !== 'verified') {
      const recorded = await recordMfaEvent('mfa_enrolled', { userId: user!.id, actorId: user!.id, requestId })
      if (!recorded) logger.error({ event: 'mfa_audit_failed', requestId, userId: user!.id }, 'MFA setup not audited')
    }
    return { verified: true }
  },
)
