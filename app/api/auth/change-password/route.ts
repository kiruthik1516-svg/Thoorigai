import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { activeRoles } from '@/lib/auth/permissions'
import { logger } from '@/lib/logger'
import { passwordSchema } from '@/lib/validation'
import { ValidationError } from '@/lib/http/errors'
import { isCurrentPassword } from '@/lib/auth/verify-password'

const changeSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(1024),
  newPassword: passwordSchema,
})

/**
 * A signed-in person changes their own password. The current password must be right (a borrowed
 * session or unlocked computer is not enough), the limit is tight because this endpoint is a
 * password-guessing oracle, and other sessions are signed out afterwards.
 */
export const POST = withApi(
  { roles: activeRoles, body: changeSchema, userRateLimit: { limit: 5, window: '15 m' } },
  async ({ body, user, requestId, supabase }) => {
    if (!user?.email) throw new ValidationError('This account has no sign-in email.')
    if (body.newPassword === body.currentPassword) {
      throw new ValidationError('Choose a new password that is different from your current one.')
    }
    if (!(await isCurrentPassword(user.email, body.currentPassword))) {
      logger.warn({ event: 'password_change_wrong_current', requestId, userId: user.id }, 'Wrong current password')
      throw new ValidationError('Your current password is incorrect.')
    }

    const { error } = await supabase!.auth.updateUser({ password: body.newPassword })
    if (error) {
      if (error.code === 'same_password') {
        throw new ValidationError('Choose a new password that is different from your current one.')
      }
      if (error.code === 'weak_password') throw new ValidationError(error.message)
      throw error
    }

    // Keep this browser signed in; end every other session.
    const { error: signOutError } = await supabase!.auth.signOut({ scope: 'others' })
    if (signOutError) {
      logger.warn({ event: 'password_change_signout_failed', requestId, userId: user.id }, 'Sign-out of others failed')
    }
    logger.info({ event: 'password_changed', requestId, userId: user.id }, 'Password changed')
    return { changed: true }
  },
)
