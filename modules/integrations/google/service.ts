import 'server-only'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'
import { getOAuthClient } from './config'
import { GoogleApiError, GoogleReconnectError } from './errors'
import { refreshAccessToken, revokeToken } from './oauth'

export type GoogleConnection = {
  accountEmail: string
  scopes: string[]
  status: 'connected' | 'needs_reconnect'
  lastError: string | null
  lastCheckedAt: string | null
  connectedAt: string
}

export type GoogleStorage = { usedBytes: number; limitBytes: number | null }

/** The connection as an admin sees it (row-level security allows only admins). Never includes the token. */
export async function getGoogleConnection(): Promise<GoogleConnection | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('google_connection')
    .select('account_email, scopes, status, last_error, last_checked_at, connected_at')
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    accountEmail: data.account_email,
    scopes: data.scopes,
    status: data.status === 'needs_reconnect' ? 'needs_reconnect' : 'connected',
    lastError: data.last_error,
    lastCheckedAt: data.last_checked_at,
    connectedAt: data.connected_at,
  }
}

/** Save the account and its refresh token (the token goes to Vault). */
export async function saveGoogleConnection(
  input: { email: string; scopes: string[]; refreshToken: string },
  actorId: string,
  requestId?: string,
) {
  const admin = getSupabaseAdminClient(requestId, actorId)
  const { error } = await admin.rpc('google_save_connection', {
    p_account_email: input.email,
    p_scopes: input.scopes,
    p_refresh_token: input.refreshToken,
    p_connected_by: actorId,
  })
  if (error) throw error
  forgetAccessToken()
}

// A short-lived access token is reused until a minute before it expires.
let cached: { token: string; expiresAt: number } | null = null
const EXPIRY_MARGIN_MS = 60_000

export function forgetAccessToken() {
  cached = null
}

/**
 * An access token for Google's APIs, refreshed from the saved login when needed. When Google refuses the
 * login the connection is marked "needs reconnect" and GoogleReconnectError is thrown.
 */
export async function getGoogleAccessToken(now = Date.now()): Promise<string> {
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > now) return cached.token

  const admin = getSupabaseAdminClient()
  const { data: refreshToken, error } = await admin.rpc('google_refresh_token')
  if (error) throw error
  if (!refreshToken) throw new GoogleReconnectError('Google is not connected.')

  try {
    const { accessToken, expiresInSeconds } = await refreshAccessToken(getOAuthClient(), refreshToken)
    cached = { token: accessToken, expiresAt: now + expiresInSeconds * 1000 }
    return accessToken
  } catch (failure) {
    cached = null
    if (failure instanceof GoogleReconnectError) {
      await admin.rpc('google_mark_status', { p_status: 'needs_reconnect', p_error: 'Google refused the saved login.' })
    }
    throw failure
  }
}

const aboutSchema = z.object({
  user: z.object({ emailAddress: z.string().email() }),
  storageQuota: z.object({ limit: z.string().optional(), usage: z.string().optional() }).default({}),
})

/** Ask Drive who we are and how full the account is. Proves the login works and records the result. */
export async function checkGoogleConnection(): Promise<{ email: string; storage: GoogleStorage }> {
  const admin = getSupabaseAdminClient()
  const token = await getGoogleAccessToken()
  const response = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)',
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
  )
  if (!response.ok) {
    const reason =
      response.status === 401 || response.status === 403
        ? 'Drive refused the request.'
        : `Drive answered ${response.status}.`
    if (response.status === 401) {
      forgetAccessToken()
      await admin.rpc('google_mark_status', { p_status: 'needs_reconnect', p_error: reason })
      throw new GoogleReconnectError()
    }
    throw new GoogleApiError(reason, response.status)
  }
  const parsed = aboutSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new GoogleApiError('Drive returned an unexpected answer.')

  await admin.rpc('google_mark_status', { p_status: 'connected' })
  return {
    email: parsed.data.user.emailAddress,
    storage: {
      usedBytes: Number(parsed.data.storageQuota.usage ?? 0),
      limitBytes: parsed.data.storageQuota.limit ? Number(parsed.data.storageQuota.limit) : null,
    },
  }
}

/** Revoke the grant at Google (best effort) and delete the saved login. */
export async function disconnectGoogle(actorId: string, requestId?: string) {
  const admin = getSupabaseAdminClient(requestId, actorId)
  const { data: refreshToken } = await admin.rpc('google_refresh_token')
  if (refreshToken) await revokeToken(refreshToken)
  const { error } = await admin.rpc('google_disconnect')
  if (error) throw error
  forgetAccessToken()
}
