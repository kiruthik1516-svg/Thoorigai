import 'server-only'
import { clientEnv } from '@/lib/env'
import { getServerEnv } from '@/lib/env.server'
import { GoogleNotConfiguredError } from './errors'
import type { OAuthClient } from './oauth'

/** Where Google sends the admin back after the consent screen. Register this exact URL in Google Cloud. */
export function googleRedirectUri(): string {
  return `${clientEnv.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}/api/integrations/google/callback`
}

/** True once both OAuth settings are present in the environment. */
export function isGoogleConfigured(): boolean {
  const env = getServerEnv()
  return Boolean(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET)
}

/** The OAuth client, or a clear error when the settings are missing. */
export function getOAuthClient(): OAuthClient {
  const env = getServerEnv()
  if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) throw new GoogleNotConfiguredError()
  return {
    clientId: env.GOOGLE_OAUTH_CLIENT_ID,
    clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET,
    redirectUri: googleRedirectUri(),
  }
}
