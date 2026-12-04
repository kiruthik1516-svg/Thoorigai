import { withApi } from '@/lib/http/handler'
import { activeRoles } from '@/lib/auth/permissions'
import { logger } from '@/lib/logger'
import { passwordSchema } from '@/lib/validation'
import { ForbiddenError, ValidationError } from '@/lib/http/errors'
import { z } from 'zod'

const resetSchema = z.object({ password: passwordSchema })

/**
 * Sets a new password for the account the recovery link signed in. The link only creates a session;
 * this route applies the same password rules as signup, then ends every session for the account so
 * a stolen or stale login cannot outlive the reset.
 */
export const POST = withApi(
  { roles: [...activeRoles, 'pending'], body: resetSchema, userRateLimit: { limit: 5, window: '15 m' } },
  async ({ body, user, requestId, supabase }) => {
    const { data: profile } = await supabase!.from('profiles').select('disabled_at').eq('id', user!.id).maybeSingle()
    if (profile?.disabled_at) {
      throw new ForbiddenError('This account has been disabled. Contact your academy administrator.')
    }

    const { error } = await supabase!.auth.updateUser({ password: body.password })
    if (error) {
      if (error.code === 'same_password') {
        throw new ValidationError('Choose a password you have not used before.')
      }
      if (error.code === 'weak_password') throw new ValidationError(error.message)
      throw error
    }

    // Revoke every session (this one included); the person signs in again with the new password.
    const { error: signOutError } = await supabase!.auth.signOut({ scope: 'global' })
    if (signOutError) {
      logger.warn({ event: 'password_reset_signout_failed', requestId, userId: user!.id }, 'Global sign-out failed')
    }
    logger.info({ event: 'password_reset_completed', requestId, userId: user!.id }, 'Password reset completed')
    return { reset: true }
  },
)
