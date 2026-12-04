import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/security/csrf', () => ({ validateMutationRequest: () => null }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn() }))

const state = vi.hoisted(() => ({
  rateAllowed: true,
  sendError: null as null | { code: string; status: number },
  sentTo: [] as string[],
  signedIn: true,
  role: 'staff' as string,
  /** Role of the account whose password is being reset. */
  targetRole: 'staff' as string,
  disabledAt: null as string | null,
  updateError: null as null | { code: string; message: string },
  updatedPassword: null as string | null,
  signOutScope: null as string | null,
  authEmail: 'person@example.test' as string | null,
  auditError: null as null | { code: string },
  auditRows: [] as Record<string, unknown>[],
  linkResult: { link: 'https://app.example.test/reset-password?token_hash=abc&type=recovery', error: null } as {
    link: string | null
    error: null | { code: string }
  },
}))

vi.mock('@/lib/security/rate-limit', () => ({
  rateLimit: async () => ({ success: state.rateAllowed, retryAfterSeconds: 30 }),
}))
vi.mock('@/lib/auth/password-reset', () => ({
  sendPasswordResetEmail: async (email: string) => {
    state.sentTo.push(email)
    return state.sendError
  },
  generatePasswordResetLink: async () => state.linkResult,
}))

const profiles = () => {
  const query: Record<string, unknown> = {}
  query.select = () => query
  query.eq = () => query
  query.single = async () => ({ data: { role: state.role }, error: null })
  query.insert = async (row: Record<string, unknown>) => {
    if (!state.auditError) state.auditRows.push(row)
    return { error: state.auditError }
  }
  query.maybeSingle = async () => ({
    data: { id: 'u1', disabled_at: state.disabledAt, role: state.targetRole },
    error: null,
  })
  return query
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => profiles(),
    auth: {
      getUser: async () => ({
        data: { user: state.signedIn ? { id: '11111111-1111-4111-8111-111111111111' } : null },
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
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdminClient: () => ({
    from: () => profiles(),
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: state.authEmail ? { email: state.authEmail } : null }, error: null }),
      },
    },
  }),
}))

const post = (path: string, body: unknown) =>
  new Request(`https://app.example.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://app.example.test', host: 'app.example.test' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  Object.assign(state, {
    rateAllowed: true,
    sendError: null,
    sentTo: [],
    signedIn: true,
    role: 'staff',
    targetRole: 'staff',
    disabledAt: null,
    updateError: null,
    updatedPassword: null,
    signOutScope: null,
    authEmail: 'person@example.test',
    auditError: null,
    auditRows: [],
    linkResult: { link: 'https://app.example.test/reset-password?token_hash=abc&type=recovery', error: null },
  })
})

describe('POST /api/auth/forgot-password', () => {
  it('sends the link and answers with the generic message', async () => {
    const { POST } = await import('@/app/api/auth/forgot-password/route')
    const response = await POST(post('/api/auth/forgot-password', { email: ' Person@Example.test ' }))
    expect(response.status).toBe(200)
    expect(state.sentTo).toEqual(['person@example.test'])
    expect((await response.json()).data.message).toMatch(/if an account exists/i)
  })

  it('gives the same answer when the email provider fails, so accounts cannot be discovered', async () => {
    state.sendError = { code: 'over_email_send_rate_limit', status: 429 }
    const { POST } = await import('@/app/api/auth/forgot-password/route')
    const response = await POST(post('/api/auth/forgot-password', { email: 'nobody@example.test' }))
    expect(response.status).toBe(200)
  })

  it('rejects a malformed email without sending anything', async () => {
    const { POST } = await import('@/app/api/auth/forgot-password/route')
    const response = await POST(post('/api/auth/forgot-password', { email: 'not-an-email' }))
    expect(response.status).toBe(400)
    expect(state.sentTo).toEqual([])
  })

  it('rate limits repeated requests', async () => {
    state.rateAllowed = false
    const { POST } = await import('@/app/api/auth/forgot-password/route')
    const response = await POST(post('/api/auth/forgot-password', { email: 'person@example.test' }))
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('30')
    expect(state.sentTo).toEqual([])
  })
})

describe('POST /api/auth/reset-password', () => {
  it('sets the password and signs out every session', async () => {
    const { POST } = await import('@/app/api/auth/reset-password/route')
    const response = await POST(post('/api/auth/reset-password', { password: 'Newpass123' }))
    expect(response.status).toBe(200)
    expect(state.updatedPassword).toBe('Newpass123')
    expect(state.signOutScope).toBe('global')
  })

  it('applies the signup password rules', async () => {
    const { POST } = await import('@/app/api/auth/reset-password/route')
    const response = await POST(post('/api/auth/reset-password', { password: 'onlyletters' }))
    expect(response.status).toBe(400)
    expect(state.updatedPassword).toBeNull()
  })

  it('requires the session created by the reset link', async () => {
    state.signedIn = false
    const { POST } = await import('@/app/api/auth/reset-password/route')
    const response = await POST(post('/api/auth/reset-password', { password: 'Newpass123' }))
    expect(response.status).toBe(401)
    expect(state.updatedPassword).toBeNull()
  })

  it('refuses a disabled account', async () => {
    state.role = 'pending'
    state.disabledAt = '2026-11-01T00:00:00Z'
    const { POST } = await import('@/app/api/auth/reset-password/route')
    const response = await POST(post('/api/auth/reset-password', { password: 'Newpass123' }))
    expect(response.status).toBe(403)
    expect(state.updatedPassword).toBeNull()
  })

  it('tells the user when the new password equals the old one', async () => {
    state.updateError = { code: 'same_password', message: 'same' }
    const { POST } = await import('@/app/api/auth/reset-password/route')
    const response = await POST(post('/api/auth/reset-password', { password: 'Newpass123' }))
    expect(response.status).toBe(400)
    expect((await response.json()).error.message).toMatch(/not used before/i)
  })
})

describe('POST /api/admin/users/reset-password', () => {
  const userId = '22222222-2222-4222-8222-222222222222'

  it('emails the user and masks the address in the answer', async () => {
    state.role = 'admin'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId }))
    expect(response.status).toBe(200)
    expect(state.sentTo).toEqual(['person@example.test'])
    expect((await response.json()).data.email).toBe('p***@example.test')
  })

  it('is not for staff', async () => {
    state.role = 'staff'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId }))
    expect(response.status).toBe(403)
    expect(state.sentTo).toEqual([])
  })

  it('lets a moderator reset a staff account', async () => {
    state.role = 'moderator'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId }))
    expect(response.status).toBe(200)
    expect(state.sentTo).toEqual(['person@example.test'])
  })

  it('does not let a moderator reset an admin, whose reset link would sign in as that admin', async () => {
    state.role = 'moderator'
    state.targetRole = 'admin'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId, mode: 'link' }))
    expect(response.status).toBe(403)
    expect(state.auditRows).toEqual([])
  })

  it('does not email a disabled account', async () => {
    state.role = 'admin'
    state.disabledAt = '2026-11-01T00:00:00Z'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId }))
    expect(response.status).toBe(409)
    expect(state.sentTo).toEqual([])
  })

  it('creates a link when email is not an option, and records it in the audit log', async () => {
    state.role = 'admin'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId, mode: 'link' }))
    expect(response.status).toBe(200)
    const data = (await response.json()).data
    expect(data.link).toContain('/reset-password?token_hash=')
    expect(state.sentTo).toEqual([])
    expect(state.auditRows).toHaveLength(1)
    expect(state.auditRows[0]).toMatchObject({ record_id: userId, action: 'update' })
  })

  it('does not hand out a link when the audit entry cannot be written', async () => {
    state.role = 'admin'
    state.auditError = { code: '42501' }
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId, mode: 'link' }))
    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain('token_hash')
  })

  it('reports a link that could not be created', async () => {
    state.role = 'admin'
    state.linkResult = { link: null, error: { code: 'unexpected_failure' } }
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId, mode: 'link' }))
    expect(response.status).toBe(409)
  })

  it('never creates a link for a disabled account', async () => {
    state.role = 'admin'
    state.disabledAt = '2026-11-01T00:00:00Z'
    const { POST } = await import('@/app/api/admin/users/reset-password/route')
    const response = await POST(post('/api/admin/users/reset-password', { userId, mode: 'link' }))
    expect(response.status).toBe(409)
    expect(state.auditRows).toHaveLength(0)
  })
})
