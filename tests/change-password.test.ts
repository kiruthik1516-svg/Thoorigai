import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/security/csrf', () => ({ validateMutationRequest: () => null }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: async () => ({ success: true, retryAfterSeconds: 1 }) }))

const state = vi.hoisted(() => ({
  signedIn: true,
  role: 'staff',
  email: 'person@example.test' as string | null,
  currentIsRight: true,
  checkedWith: null as null | { email: string; password: string },
  updateError: null as null | { code: string; message: string },
  updatedPassword: null as string | null,
  signOutScope: null as string | null,
}))

vi.mock('@/lib/auth/verify-password', () => ({
  isCurrentPassword: async (email: string, password: string) => {
    state.checkedWith = { email, password }
    return state.currentIsRight
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => {
      const query: Record<string, unknown> = {}
      query.select = () => query
      query.eq = () => query
      query.single = async () => ({ data: { role: state.role }, error: null })
      return query
    },
    auth: {
      getUser: async () => ({
        data: { user: state.signedIn ? { id: 'u1', email: state.email } : null },
        error: state.signedIn ? null : { message: 'no session' },
      }),
      updateUser: async ({ password }: { password: string }) => {
        state.updatedPassword = password
        return { error: state.updateError }
      },
      signOut: async ({ scope }: { scope: string }) => {
        state.signOutScope = scope
        return { error: null }
      },
    },
  }),
}))

const post = (body: unknown) =>
  new Request('https://app.example.test/api/auth/change-password', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://app.example.test', host: 'app.example.test' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  Object.assign(state, {
    signedIn: true,
    role: 'staff',
    email: 'person@example.test',
    currentIsRight: true,
    checkedWith: null,
    updateError: null,
    updatedPassword: null,
    signOutScope: null,
  })
})

describe('POST /api/auth/change-password', () => {
  it('changes the password and signs out only the other sessions', async () => {
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Oldpass123', newPassword: 'Newpass456' }))
    expect(response.status).toBe(200)
    expect(state.checkedWith).toEqual({ email: 'person@example.test', password: 'Oldpass123' })
    expect(state.updatedPassword).toBe('Newpass456')
    expect(state.signOutScope).toBe('others')
  })

  it('refuses a wrong current password without changing anything', async () => {
    state.currentIsRight = false
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Wrongpass1', newPassword: 'Newpass456' }))
    expect(response.status).toBe(400)
    expect((await response.json()).error.message).toMatch(/current password is incorrect/i)
    expect(state.updatedPassword).toBeNull()
  })

  it('applies the signup password rules to the new password', async () => {
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Oldpass123', newPassword: 'onlyletters' }))
    expect(response.status).toBe(400)
    expect(state.checkedWith).toBeNull()
    expect(state.updatedPassword).toBeNull()
  })

  it('refuses a new password equal to the current one', async () => {
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Samepass123', newPassword: 'Samepass123' }))
    expect(response.status).toBe(400)
    expect(state.updatedPassword).toBeNull()
  })

  it('requires a signed-in user', async () => {
    state.signedIn = false
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Oldpass123', newPassword: 'Newpass456' }))
    expect(response.status).toBe(401)
    expect(state.updatedPassword).toBeNull()
  })

  it('does not let pending accounts use it', async () => {
    state.role = 'pending'
    const { POST } = await import('@/app/api/auth/change-password/route')
    const response = await POST(post({ currentPassword: 'Oldpass123', newPassword: 'Newpass456' }))
    expect(response.status).toBe(401)
    expect(state.updatedPassword).toBeNull()
  })
})
