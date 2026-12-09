import { NextResponse } from 'next/server'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { clientEnv } from '@/lib/env'
import { getOAuthClient, isGoogleConfigured } from '@/modules/integrations/google/config'
import { buildAuthUrl, createOAuthRequest } from '@/modules/integrations/google/oauth'
import { GOOGLE_SCOPES } from '@/modules/integrations/google/scopes'
import {
  encodeOAuthCookie,
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  OAUTH_MAX_AGE_SECONDS,
} from '@/modules/integrations/google/state'

export const dynamic = 'force-dynamic'

const settingsUrl = (result: string) =>
  new URL(`/settings/integrations?google=${result}`, clientEnv.NEXT_PUBLIC_APP_URL)

/** Starts the Google sign-in: an admin is sent to Google's consent screen. */
export async function GET() {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'integrations', 'manage')) {
    return NextResponse.redirect(
      new URL('/no-access?section=integrations&action=manage', clientEnv.NEXT_PUBLIC_APP_URL),
    )
  }
  if (!isGoogleConfigured()) return NextResponse.redirect(settingsUrl('not_configured'))

  const request = createOAuthRequest()
  const response = NextResponse.redirect(buildAuthUrl(getOAuthClient(), request, GOOGLE_SCOPES))
  response.cookies.set(OAUTH_COOKIE, encodeOAuthCookie(request), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: OAUTH_COOKIE_PATH,
    maxAge: OAUTH_MAX_AGE_SECONDS,
  })
  return response
}
