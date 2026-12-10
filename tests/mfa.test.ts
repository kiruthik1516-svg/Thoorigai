import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn(), captureMessage: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: async () => ({ success: true, retryAfterSeconds: 0 }) }))

const state = vi.hoisted(() => ({
  role: 'admin',
  factors: [] as { id: string; status: string }[],
  claims: {} as Record<string, unknown>,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1', factors: state.factors } }, error: null }),
      getClaims: async () => ({ data: { claims: state.claims }, error: null }),
    },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        single: async () => ({ data: { role: state.role }, error: null }),
      }
      return query
    },
  }),
}))

import { withApi } from '@/lib/http/handler'
import { hasRecentMfa, MFA_REAUTH_SECONDS, mfaEnforced, needsMfa } from '@/lib/auth/mfa'
import { activeRoles } from '@/lib/auth/permissions'

const now = () => Math.floor(Date.now() / 1000)
const withCode = (secondsAgo = 0) => ({ aal: 'aal2', amr: [{ method: 'totp', timestamp: now() - secondsAgo }] })
const passwordOnly = () => ({ aal: 'aal1', amr: [{ method: 'password', timestamp: now() }] })

const get = () => new Request('https://app.example.test/api/thing')
const post = (body: unknown) =>
  new Request('https://app.example.test/api/thing', {
    method: 'POST',
    headers: { origin: 'https://app.example.test', host: 'app.example.test', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
const errorCode = async (response: Response) => (await response.json()).error?.code

beforeEach(() => {
  vi.stubEnv('MFA_REQUIRED', 'true')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.test')
  state.role = 'admin'
  state.factors = []
  state.claims = passwordOnly()
})
afterEach(() => vi.unstubAllEnvs())

describe('who needs a sign-in code', () => {
  it('requires it from admins and moderators, and from anyone who has set one up', () => {
    expect(needsMfa('admin', [])).toBe(true)
    expect(needsMfa('moderator', undefined)).toBe(true)
    expect(needsMfa('staff', [])).toBe(false)
    expect(needsMfa('staff', [{ status: 'unverified' }])).toBe(false)
    expect(needsMfa('staff', [{ status: 'verified' }])).toBe(true)
  })

  it('is on in production unless switched off', () => {
    vi.stubEnv('MFA_REQUIRED', '')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('PLAYWRIGHT_TEST', '')
    expect(mfaEnforced()).toBe(true)
    vi.stubEnv('MFA_REQUIRED', 'false')
    expect(mfaEnforced()).toBe(false)
  })

  it('counts a code as recent only within the window', () => {
    expect(hasRecentMfa(withCode(10))).toBe(true)
    expect(hasRecentMfa(withCode(MFA_REAUTH_SECONDS + 1))).toBe(false)
    expect(hasRecentMfa(passwordOnly())).toBe(false)
  })
})

describe('the API wrapper', () => {
  const read = withApi({ roles: activeRoles }, async () => ({ ok: true }))

  it('refuses a manager who has only entered the password', async () => {
    const response = await read(get())
    expect(response.status).toBe(403)
    expect(await errorCode(response)).toBe('MFA_REQUIRED')
  })

  it('lets them through once the code is entered', async () => {
    state.claims = withCode()
    expect((await read(get())).status).toBe(200)
  })

  it('does not ask staff without an authenticator', async () => {
    state.role = 'staff'
    expect((await read(get())).status).toBe(200)
  })

  it('lets the sign-in code routes through without it', async () => {
    const setup = withApi({ roles: activeRoles, allowWithoutMfa: true }, async () => ({ ok: true }))
    expect((await setup(get())).status).toBe(200)
  })

  it('asks again before a high-risk change when the code is old', async () => {
    const risky = withApi({ roles: ['admin'], recentMfa: true }, async () => ({ ok: true }))
    state.claims = withCode(MFA_REAUTH_SECONDS + 60)
    const response = await risky(post({}))
    expect(response.status).toBe(403)
    expect(await errorCode(response)).toBe('MFA_REAUTH_REQUIRED')
    state.claims = withCode(30)
    expect((await risky(post({}))).status).toBe(200)
  })
})
