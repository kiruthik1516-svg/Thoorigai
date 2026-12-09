import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { GoogleApiError, GoogleReconnectError } from './errors'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo'

export type OAuthClient = { clientId: string; clientSecret: string; redirectUri: string }

const base64url = (buffer: Buffer) => buffer.toString('base64url')

/** A random state and a PKCE verifier with its S256 challenge, made fresh for every sign-in. */
export function createOAuthRequest() {
  const verifier = base64url(randomBytes(32))
  return {
    state: base64url(randomBytes(24)),
    verifier,
    challenge: base64url(createHash('sha256').update(verifier).digest()),
  }
}

/** The Google consent-screen URL. `offline` + `consent` make Google return a refresh token every time. */
export function buildAuthUrl(
  client: OAuthClient,
  request: { state: string; challenge: string },
  scopes: readonly string[],
  loginHint?: string,
): string {
  const params = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: client.redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: request.state,
    code_challenge: request.challenge,
    code_challenge_method: 'S256',
  })
  if (loginHint) params.set('login_hint', loginHint)
  return `${AUTH_URL}?${params}`
}

const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().default(''),
})

async function tokenRequest(body: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    cache: 'no-store',
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = z
      .object({ error: z.string().optional(), error_description: z.string().optional() })
      .safeParse(payload)
    const code = error.success ? error.data.error : undefined
    // invalid_grant: the refresh token was revoked, expired or the password changed.
    if (code === 'invalid_grant') throw new GoogleReconnectError()
    throw new GoogleApiError(`Google sign-in failed${code ? `: ${code}` : ''}.`, response.status)
  }
  const parsed = tokenSchema.safeParse(payload)
  if (!parsed.success) throw new GoogleApiError('Google returned an unexpected sign-in response.')
  return parsed.data
}

/** Trade the one-time code from the consent screen for tokens. */
export function exchangeCode(client: OAuthClient, code: string, verifier: string) {
  return tokenRequest({
    code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: client.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  })
}

/** A fresh short-lived access token from the saved refresh token. */
export async function refreshAccessToken(client: OAuthClient, refreshToken: string) {
  const token = await tokenRequest({
    refresh_token: refreshToken,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    grant_type: 'refresh_token',
  })
  return { accessToken: token.access_token, expiresInSeconds: token.expires_in }
}

/** Tell Google to forget the grant. Best effort: a failure here must not block disconnecting. */
export async function revokeToken(token: string): Promise<boolean> {
  try {
    const response = await fetch(REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
      cache: 'no-store',
    })
    return response.ok
  } catch {
    return false
  }
}

const userInfoSchema = z.object({ email: z.string().email(), email_verified: z.boolean().optional() })

/** The email of the account behind an access token. */
export async function fetchAccountEmail(accessToken: string): Promise<string> {
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  })
  if (!response.ok) throw new GoogleApiError('Could not read the Google account.', response.status)
  const parsed = userInfoSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new GoogleApiError('Google did not say which account this is.')
  return parsed.data.email
}
