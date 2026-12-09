import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildAuthUrl,
  createOAuthRequest,
  exchangeCode,
  fetchAccountEmail,
  refreshAccessToken,
  revokeToken,
} from './oauth'
import { GoogleApiError, GoogleReconnectError } from './errors'
import { GOOGLE_SCOPES } from './scopes'

const client = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUri: 'https://app.test/api/integrations/google/callback',
}

afterEach(() => vi.unstubAllGlobals())

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const sentBody = (fetchMock: ReturnType<typeof stubFetch>) =>
  Object.fromEntries(new URLSearchParams(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)))

describe('createOAuthRequest', () => {
  it('makes a fresh state and a verifier whose S256 hash is the challenge', () => {
    const a = createOAuthRequest()
    const b = createOAuthRequest()
    expect(a.state).not.toBe(b.state)
    expect(a.challenge).toBe(createHash('sha256').update(a.verifier).digest('base64url'))
    expect(a.verifier.length).toBeGreaterThanOrEqual(43)
  })
})

describe('buildAuthUrl', () => {
  it('asks for offline access with a consent screen, PKCE and every scope', () => {
    const url = new URL(buildAuthUrl(client, { state: 's1', challenge: 'c1' }, GOOGLE_SCOPES, 'a@b.c'))
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url.searchParams.get('client_id')).toBe('client-id')
    expect(url.searchParams.get('redirect_uri')).toBe(client.redirectUri)
    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.get('prompt')).toBe('consent')
    expect(url.searchParams.get('state')).toBe('s1')
    expect(url.searchParams.get('code_challenge')).toBe('c1')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('login_hint')).toBe('a@b.c')
    expect(url.searchParams.get('scope')?.split(' ')).toEqual([...GOOGLE_SCOPES])
  })
})

describe('exchangeCode', () => {
  it('sends the code with the verifier and returns the tokens', async () => {
    const fetchMock = stubFetch(200, { access_token: 'at', expires_in: 3599, refresh_token: 'rt', scope: 'drive' })
    const tokens = await exchangeCode(client, 'the-code', 'the-verifier')
    expect(tokens).toMatchObject({ access_token: 'at', refresh_token: 'rt' })
    expect(sentBody(fetchMock)).toMatchObject({
      code: 'the-code',
      code_verifier: 'the-verifier',
      grant_type: 'authorization_code',
      client_secret: 'client-secret',
    })
  })

  it('turns an unexpected answer into a Google error', async () => {
    stubFetch(200, { nope: true })
    await expect(exchangeCode(client, 'c', 'v')).rejects.toBeInstanceOf(GoogleApiError)
  })
})

describe('refreshAccessToken', () => {
  it('returns a new access token', async () => {
    const fetchMock = stubFetch(200, { access_token: 'new', expires_in: 3600 })
    await expect(refreshAccessToken(client, 'rt')).resolves.toEqual({ accessToken: 'new', expiresInSeconds: 3600 })
    expect(sentBody(fetchMock)).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'rt' })
  })

  it('asks for a reconnect when Google says the grant is gone', async () => {
    stubFetch(400, { error: 'invalid_grant' })
    await expect(refreshAccessToken(client, 'rt')).rejects.toBeInstanceOf(GoogleReconnectError)
  })

  it('treats any other failure as a plain Google error', async () => {
    stubFetch(500, { error: 'backend_error' })
    const failure = await refreshAccessToken(client, 'rt').catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(GoogleApiError)
    expect(failure).not.toBeInstanceOf(GoogleReconnectError)
  })
})

describe('revokeToken', () => {
  it('reports success and never throws', async () => {
    stubFetch(200, {})
    await expect(revokeToken('rt')).resolves.toBe(true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    )
    await expect(revokeToken('rt')).resolves.toBe(false)
  })
})

describe('fetchAccountEmail', () => {
  it('reads the email', async () => {
    stubFetch(200, { email: 'master@example.com', email_verified: true })
    await expect(fetchAccountEmail('at')).resolves.toBe('master@example.com')
  })
  it('fails clearly when Google answers badly', async () => {
    stubFetch(401, {})
    await expect(fetchAccountEmail('at')).rejects.toBeInstanceOf(GoogleApiError)
  })
})
