import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { generatePasswordResetLink, sendPasswordResetEmail } from '@/lib/auth/password-reset'
import { ConflictError, InternalError, NotFoundError } from '@/lib/http/errors'

const bodySchema = z.object({
  userId: z.guid(),
  // `email` sends the link; `link` returns it so the admin can hand it over when mail fails.
  mode: z.enum(['email', 'link']).default('email'),
})

/** Admin action: give a user who cannot sign in a way to choose a new password. */
export const POST = withApi(
  { roles: ['admin'], body: bodySchema, userRateLimit: { limit: 10, window: '1 m' } },
  async ({ body, user, requestId }) => {
    const adminClient = getSupabaseAdminClient(requestId, user?.id)
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, disabled_at')
      .eq('id', body.userId)
      .maybeSingle()
    if (!profile) throw new NotFoundError('User not found.')
    if (profile.disabled_at) throw new ConflictError('This account is disabled. Approve it again before resetting.')

    const { data, error: lookupError } = await adminClient.auth.admin.getUserById(body.userId)
    const email = data?.user?.email
    if (lookupError || !email) throw new NotFoundError('This user has no sign-in email.')
    const maskedEmail = email.replace(/^(.).*(@.*)$/, '$1***$2')

    if (body.mode === 'email') {
      const error = await sendPasswordResetEmail(email)
      if (error) {
        logger.error({ event: 'password_reset_email_failed', requestId, userId: body.userId, code: error.code })
        throw new ConflictError(
          'The reset email could not be sent. Use "Create a link instead" and send it to them yourself.',
        )
      }
      logger.info({ event: 'admin_password_reset_sent', requestId, userId: body.userId, actorId: user?.id })
      return { mode: 'email' as const, email: maskedEmail }
    }

    // A link lets whoever holds it sign in as this person, so it is audited and refused if the
    // audit row cannot be written.
    const { error: auditError } = await adminClient.from('audit_log').insert({
      table_name: 'auth.users',
      record_id: body.userId,
      action: 'update',
      changed_by: user!.id,
      old_values: null,
      new_values: { event: 'password_reset_link_created' },
    })
    if (auditError) {
      logger.error({ event: 'password_reset_audit_failed', requestId, userId: body.userId, code: auditError.code })
      throw new InternalError('The action could not be recorded in the audit log, so no link was created.')
    }

    const { link, error } = await generatePasswordResetLink(adminClient, email)
    if (!link) {
      logger.error({ event: 'password_reset_link_failed', requestId, userId: body.userId, code: error?.code })
      throw new ConflictError('The reset link could not be created. Try again in a few minutes.')
    }
    logger.warn({ event: 'admin_password_reset_link_created', requestId, userId: body.userId, actorId: user?.id })
    return { mode: 'link' as const, email: maskedEmail, link, expiresInMinutes: 60 }
  },
)
