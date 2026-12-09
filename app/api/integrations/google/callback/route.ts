import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { clientEnv } from '@/lib/env'
import { logger } from '@/lib/logger'
import { getOAuthClient, isGoogleConfigured } from '@/modules/integrations/google/config'
import { exchangeCode, fetchAccountEmail } from '@/modules/integrations/google/oauth'
import { missingScopes } from '@/modules/integrations/google/scopes'
import { saveGoogleConnection } from '@/modules/integrations/google/service'
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, readOAuthCookie } from '@/modules/integrations/google/state'

export const dynamic = 'force-dynamic'

/** Where Google sends the admin back. Every outcome ends on the settings page with `?google=<outcome>`. */
export async function GET(request: NextRequest) {
  const finish = (outcome: string) => {
    const response = NextResponse.redirect(
      new URL(`/settings/integrations?google=${outcome}`, clientEnv.NEXT_PUBLIC_APP_URL),
    )
    // The sign-in is over either way: the one-time state is dropped.
    response.cookies.set(OAUTH_COOKIE, '', { path: OAUTH_COOKIE_PATH, maxAge: 0 })
    return response
  }

  const profile = await getCurrentProfile()
  if (!can(profile.role, 'integrations', 'manage')) return finish('forbidden')
  if (!isGoogleConfigured()) return finish('not_configured')

  const params = request.nextUrl.searchParams
  if (params.get('error')) return finish('denied')

  const saved = readOAuthCookie(request.cookies.get(OAUTH_COOKIE)?.value, params.get('state'))
  const code = params.get('code')
  if (!saved || !code) return finish('expired')

  try {
    const tokens = await exchangeCode(getOAuthClient(), code, saved.verifier)
    if (!tokens.refresh_token) return finish('no_refresh')
    if (missingScopes(tokens.scope).length > 0) return finish('missing_scopes')

    const email = await fetchAccountEmail(tokens.access_token)
    await saveGoogleConnection(
      { email, scopes: tokens.scope.split(/\s+/).filter(Boolean), refreshToken: tokens.refresh_token },
      profile.id,
    )
    return finish('connected')
  } catch (error) {
    logger.error(
      { route: '/api/integrations/google/callback', err: error instanceof Error ? error.message : 'unknown' },
      'Google connection failed',
    )
    return finish('failed')
  }
}
