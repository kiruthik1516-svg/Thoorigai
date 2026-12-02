import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/security/csrf', () => ({ validateMutationRequest: () => null }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: async () => ({ success: true, retryAfterSeconds: 1 }) }))

const userId = '33333333-3333-4333-8333-333333333333'

const state = vi.hoisted(() => ({
  role: 'admin',
  rpcError: null as null | { code: string; message: string },
  rpcCalls: [] as unknown[],
  authError: null as null | { status: number },
  authUpdates: [] as { id: string; attributes: Record<string, unknown> }[],
  removedProfiles: [] as { id: string; removed_at: string }[],
  authEmails: {} as Record<string, string>,
  authLookupFails: [] as string[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => {
      const query: Record<string, unknown> = {}
      query.select = () => query
      query.eq = () => query
      query.single = async () => ({ data: { role: state.role }, error: null })
      query.not = () => query
      query.order = () => query
      query.limit = async () => ({ data: state.removedProfiles, error: null })
      return query
    },
    rpc: async (fn: string, args: unknown) => {
      state.rpcCalls.push({ fn, args })
      return { error: state.rpcError }
    },
    auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } }, error: null }) },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdminClient: () => ({
    auth: {
      admin: {
        updateUserById: async (id: string, attributes: Record<string, unknown>) => {
          state.authUpdates.push({ id, attributes })
          return { error: state.authError }
        },
        getUserById: async (id: string) =>
          state.authLookupFails.includes(id)
            ? { data: { user: null }, error: { status: 500, message: 'Database error loading user' } }
            : { data: { user: { id, email: state.authEmails[id] } }, error: null },
      },
    },
  }),
}))

const post = (body: unknown) =>
  new Request('https://app.example.test/api/admin/users/remove', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://app.example.test', host: 'app.example.test' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  Object.assign(state, {
    role: 'admin',
    rpcError: null,
    rpcCalls: [],
    authError: null,
    authUpdates: [],
    removedProfiles: [],
    authEmails: {},
    authLookupFails: [],
  })
})

describe('POST /api/admin/users/remove', () => {
  it('clears the profile, then renames and bans the sign-in so the email is free again', async () => {
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(post({ userId }))
    expect(response.status).toBe(200)
    expect(state.rpcCalls).toEqual([{ fn: 'admin_remove_user', args: { p_user_id: userId } }])
    expect(state.authUpdates).toHaveLength(1)
    const { id, attributes } = state.authUpdates[0]!
    expect(id).toBe(userId)
    expect(attributes.email).toBe(`removed-${userId}@removed.invalid`)
    expect(attributes.ban_duration).toBe('876000h')
    expect(attributes.app_metadata).toMatchObject({ role: 'pending', removed: true })
    expect(String(attributes.password).length).toBeGreaterThan(40)
  })

  it('does not touch the sign-in when the database refuses (account not disabled yet)', async () => {
    state.rpcError = { code: '22023', message: 'Disable the account before removing it' }
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(post({ userId }))
    expect(response.status).toBe(409)
    expect((await response.json()).error.message).toMatch(/disable the account/i)
    expect(state.authUpdates).toHaveLength(0)
  })

  it('refuses to remove yourself', async () => {
    state.rpcError = { code: '22023', message: 'You cannot remove your own account' }
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(post({ userId }))
    expect(response.status).toBe(400)
    expect(state.authUpdates).toHaveLength(0)
  })

  it('reports an unknown user', async () => {
    state.rpcError = { code: 'P0002', message: 'Profile not found' }
    const { POST } = await import('@/app/api/admin/users/remove/route')
    expect((await POST(post({ userId }))).status).toBe(404)
  })

  it('tells the admin to retry when only the sign-in step failed', async () => {
    state.authError = { status: 500 }
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(post({ userId }))
    expect(response.status).toBe(409)
    const body = await response.json()
    expect(body.error.message).toMatch(/removal incomplete/i)
    // The page uses this to move the account into its "Removal incomplete" list.
    expect(body.error.details).toEqual({ stage: 'release-email', userId })
  })

  it('finishes a half-done removal on retry (the database step is a no-op the second time)', async () => {
    // First attempt: the sign-in step fails.
    state.authError = { status: 500 }
    const { POST } = await import('@/app/api/admin/users/remove/route')
    expect((await POST(post({ userId }))).status).toBe(409)
    // Retry: admin_remove_user returns early for an already-removed profile, then the email is released.
    state.authError = null
    const retry = await POST(post({ userId }))
    expect(retry.status).toBe(200)
    expect(state.rpcCalls).toHaveLength(2)
    expect(state.authUpdates.at(-1)!.attributes.email).toBe(`removed-${userId}@removed.invalid`)
  })

  it('is admin only', async () => {
    state.role = 'staff'
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(post({ userId }))
    expect(response.status).toBe(403)
    expect(state.rpcCalls).toHaveLength(0)
    expect(state.authUpdates).toHaveLength(0)
  })

  it('rejects a malformed user id', async () => {
    const { POST } = await import('@/app/api/admin/users/remove/route')
    expect((await POST(post({ userId: 'nope' }))).status).toBe(400)
    expect(state.rpcCalls).toHaveLength(0)
  })
})

describe('GET /api/admin/users/remove (removals that did not finish)', () => {
  const finished = '44444444-4444-4444-8444-444444444444'
  const stuck = '55555555-5555-4555-8555-555555555555'
  const unreadable = '66666666-6666-4666-8666-666666666666'
  const get = () =>
    new Request('https://app.example.test/api/admin/users/remove', {
      headers: { origin: 'https://app.example.test', host: 'app.example.test' },
    })

  it('lists removed profiles whose sign-in email was not released, or could not be read', async () => {
    state.removedProfiles = [
      { id: finished, removed_at: '2026-12-02T12:11:00Z' },
      { id: stuck, removed_at: '2026-12-02T12:10:43Z' },
      { id: unreadable, removed_at: '2026-12-02T12:12:05Z' },
    ]
    state.authEmails = { [finished]: `removed-${finished}@removed.invalid`, [stuck]: 'still.here@thoorigai.test' }
    state.authLookupFails = [unreadable]
    const { GET } = await import('@/app/api/admin/users/remove/route')
    const response = await GET(get())
    expect(response.status).toBe(200)
    expect((await response.json()).data.incomplete).toEqual([
      { id: stuck, removedAt: '2026-12-02T12:10:43Z' },
      { id: unreadable, removedAt: '2026-12-02T12:12:05Z' },
    ])
  })

  it('returns an empty list when nothing was removed', async () => {
    const { GET } = await import('@/app/api/admin/users/remove/route')
    expect((await (await GET(get())).json()).data.incomplete).toEqual([])
  })

  it('is admin only', async () => {
    state.role = 'staff'
    const { GET } = await import('@/app/api/admin/users/remove/route')
    expect((await GET(get())).status).toBe(403)
  })
})
