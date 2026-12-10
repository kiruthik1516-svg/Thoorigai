import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/security/csrf', () => ({ validateMutationRequest: () => null }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn(), captureMessage: vi.fn() }))
vi.mock('@/modules/notifications/service', () => ({ createNotification: vi.fn() }))
vi.mock('@/lib/auth/password-reset', () => ({ sendPasswordResetEmail: vi.fn() }))

const state = vi.hoisted(() => ({
  limiterDown: false,
  failClosedCalls: [] as unknown[],
  createUserError: null as null | { name: string; message: string; code: string },
}))

vi.mock('@/lib/security/rate-limit', () => {
  class RateLimitUnavailableError extends Error {}
  return {
    RateLimitUnavailableError,
    rateLimit: async (_key: string, _limit: number, _window: string, options?: { failClosed?: boolean }) => {
      state.failClosedCalls.push(options?.failClosed)
      if (state.limiterDown) throw new RateLimitUnavailableError()
      return { success: true, retryAfterSeconds: 0 }
    },
  }
})
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdminClient: () => ({
    auth: { admin: { createUser: async () => ({ data: { user: null }, error: state.createUserError }) } },
  }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import { POST as signup } from '@/app/api/auth/signup/route'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route'
import { POST as redeemInvite } from '@/app/api/auth/redeem-invite/route'
import { GET as verifyInvite } from '@/app/api/auth/verify-invite/route'

const post = (body: unknown) =>
  new Request('https://app.example.test/api/auth', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

const newAccount = { fullName: 'Test Person', email: 'person@example.test', password: 'Str0ng!Passw0rd#2026' }

beforeEach(() => {
  state.limiterDown = false
  state.failClosedCalls = []
  state.createUserError = null
})

describe('signup does not reveal whether an email has an account', () => {
  it('answers an existing account exactly like any other failure', async () => {
    const answer = async (error: NonNullable<typeof state.createUserError>) => {
      state.createUserError = error
      const response = await signup(post(newAccount))
      return { status: response.status, body: await response.json() }
    }

    const existing = await answer({
      name: 'AuthApiError',
      message: 'A user with this email address has already been registered',
      code: 'email_exists',
    })
    const other = await answer({ name: 'AuthApiError', message: 'Database error', code: 'unexpected_failure' })

    expect(existing).toEqual(other)
    expect(existing.status).toBe(400)
    expect(JSON.stringify(existing.body)).not.toMatch(/already|exists|registered/i)
  })
})

describe('public auth routes refuse requests when the shared rate limiter is unavailable', () => {
  const routes: [string, () => Promise<Response>][] = [
    ['signup', () => signup(post(newAccount))],
    ['login', () => login(post({ email: newAccount.email, password: newAccount.password }))],
    ['forgot password', () => forgotPassword(post({ email: newAccount.email }))],
    ['redeem invite', () => redeemInvite(post({ ...newAccount, code: 'ABC123' }))],
    ['verify invite', () => verifyInvite(new Request('https://app.example.test/api/auth/verify-invite?code=ABC123'))],
  ]

  it.each(routes)('%s asks to fail closed and answers 503', async (_name, call) => {
    state.limiterDown = true
    const response = await call()
    expect(response.status).toBe(503)
    expect(state.failClosedCalls.length).toBeGreaterThan(0)
    expect(state.failClosedCalls.every((value) => value === true)).toBe(true)
  })
})
