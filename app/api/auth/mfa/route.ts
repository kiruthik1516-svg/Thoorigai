import QRCode from 'qrcode'
import { withApi } from '@/lib/http/handler'
import { activeRoles } from '@/lib/auth/permissions'
import { hasAuthenticator } from '@/lib/auth/mfa'
import { ConflictError, InternalError } from '@/lib/http/errors'
import { logger } from '@/lib/logger'
import { brand } from '@/lib/brand'

/** Whether this account already has an authenticator app, so the page knows to set one up or ask for a code. */
export const GET = withApi({ roles: activeRoles, allowWithoutMfa: true }, async ({ user }) => {
  const factor = user!.factors?.find((f) => f.status === 'verified')
  return { factorId: factor?.id ?? null }
})

/** Starts setting up an authenticator app. It counts only once a code from it has been verified. */
export const POST = withApi(
  { roles: activeRoles, allowWithoutMfa: true, userRateLimit: { limit: 10, window: '15 m' } },
  async ({ user, supabase, requestId }) => {
    // Otherwise a stolen password could add the thief's own phone next to the real one.
    if (hasAuthenticator(user!.factors)) {
      throw new ConflictError('An authenticator app is already set up for this account.')
    }
    // An abandoned earlier attempt would block the new one.
    for (const unfinished of user!.factors ?? []) {
      await supabase!.auth.mfa.unenroll({ factorId: unfinished.id })
    }
    const { data, error } = await supabase!.auth.mfa.enroll({ factorType: 'totp', issuer: brand.displayName })
    if (error) {
      logger.error({ event: 'mfa_enroll_failed', requestId, userId: user!.id, code: error.code }, 'MFA setup failed')
      throw new InternalError('The authenticator setup could not be started. Try again in a minute.')
    }
    return {
      factorId: data.id,
      qrCode: await QRCode.toDataURL(data.totp.uri, { margin: 1, width: 220 }),
      secret: data.totp.secret,
    }
  },
)
