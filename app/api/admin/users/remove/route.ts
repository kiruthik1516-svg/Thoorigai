import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/http/errors'
import { RELEASE_EMAIL_STAGE, findIncompleteRemovals, removedEmailFor } from '@/lib/users/removal'

const bodySchema = z.object({ userId: z.guid() })

/** How many of the most recent removals the Users page checks for an unreleased email. */
const REMOVAL_CHECK_LIMIT = 50

// Same effectively-permanent ban the disable action uses.
const BAN_DURATION = '876000h'

function removalError(error: { code?: string; message: string }) {
  if (error.code === 'P0002') return new NotFoundError('User not found.')
  if (error.code === '22023') {
    return error.message.includes('own account') ? new ValidationError(error.message) : new ConflictError(error.message)
  }
  if (error.code === '42501') return new ForbiddenError('Admin access required.')
  return null
}

/**
 * Admin action: permanently remove a former user. The account must already be disabled. Personal
 * details are cleared in the database (the profile row stays so history keeps its attribution) and
 * the Auth user is renamed to an unusable address so the real email can register again later.
 * Safe to repeat if the second step failed the first time.
 */
export const POST = withApi(
  {
    roles: rolesFor('users', 'delete'),
    body: bodySchema,
    recentMfa: true,
    userRateLimit: { limit: 5, window: '1 m' },
  },
  async ({ body, user, requestId, supabase }) => {
    // Database first: it checks every rule (admin, not yourself, already disabled) before anything
    // irreversible happens to the sign-in.
    const { error } = await supabase!.rpc('admin_remove_user', { p_user_id: body.userId })
    if (error) {
      const mapped = removalError(error)
      if (mapped) throw mapped
      throw error
    }

    const adminClient = getSupabaseAdminClient(requestId, user?.id)
    const { error: authError } = await adminClient.auth.admin.updateUserById(body.userId, {
      email: removedEmailFor(body.userId),
      email_confirm: true,
      // Nobody knows this password; the account is banned as well.
      password: `${randomBytes(32).toString('base64url')}aA1`,
      user_metadata: { full_name: 'Former staff member' },
      app_metadata: { role: 'pending', removed: true },
      ban_duration: BAN_DURATION,
    })
    if (authError) {
      logger.error(
        { event: 'user_removal_auth_failed', requestId, userId: body.userId, status: authError.status },
        'Removed profile but could not release the sign-in email',
      )
      // The profile is already removed, so it leaves the users list. The Users page lists these
      // under "Removal incomplete" (lib/users/removal) with a Retry button that calls this route again.
      throw new ConflictError(
        'The account was cleared but its sign-in email could not be released yet. It is listed under "Removal incomplete" on the Users page; retry from there.',
        { stage: RELEASE_EMAIL_STAGE, userId: body.userId },
      )
    }

    logger.warn(
      { event: 'user_removed', requestId, userId: body.userId, actorId: user?.id },
      'User permanently removed',
    )
    return { removed: true, userId: body.userId }
  },
)

/**
 * Admin: removals whose second step failed. The profile is cleared, so it is no longer in the users
 * list, but the Auth email was never released. The Users page lists these with a Retry button
 * (which POSTs here again). Only the most recent REMOVAL_CHECK_LIMIT removals are checked.
 */
export const GET = withApi({ roles: rolesFor('users', 'delete') }, async ({ supabase, requestId, user }) => {
  const { data, error } = await supabase!
    .from('profiles')
    .select('id,removed_at')
    .not('removed_at', 'is', null)
    .order('removed_at', { ascending: false })
    .limit(REMOVAL_CHECK_LIMIT)
  if (error) throw error
  if (!data?.length) return { incomplete: [] }

  const adminClient = getSupabaseAdminClient(requestId, user?.id)
  const incomplete = await findIncompleteRemovals(data, async (userId) => {
    const { data: found, error: authError } = await adminClient.auth.admin.getUserById(userId)
    if (authError) throw authError
    return found.user?.email
  })
  return { incomplete }
})
