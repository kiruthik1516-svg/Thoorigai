import { beforeEach, describe, expect, it, vi } from 'vitest'

// Moderators manage staff and pending accounts only (decision 2026-12-04). The database refuses the rest too
// (supabase/tests/role_hierarchy.test.sql); these tests cover the API, which also runs service-role actions the
// database cannot check.

vi.mock('server-only', () => ({}))
vi.mock('@/lib/security/csrf', () => ({ validateMutationRequest: () => null }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logProductEvent: vi.fn(),
}))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: async () => ({ success: true, retryAfterSeconds: 1 }) }))

const targetId = '44444444-4444-4444-8444-444444444444'

const state = vi.hoisted(() => ({
  role: 'moderator',
  targetRole: 'staff',
  rpcCalls: [] as { fn: string; args: unknown }[],
  inviteInserts: [] as Record<string, unknown>[],
  inviteRoleFilter: null as unknown,
  createdUsers: [] as Record<string, unknown>[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      const query: Record<string, unknown> = {}
      query.select = () => query
      query.eq = () => query
      query.is = () => query
      query.order = () => query
      query.limit = async () => ({ data: [], error: null })
      query.in = (column: string, values: unknown) => {
        if (table === 'invite_codes') state.inviteRoleFilter = { column, values }
        return query
      }
      // The signed-in user's profile (withApi) ...
      query.single = async () =>
        table === 'invite_codes'
          ? {
              data: { id: 'i1', code: 'X', role: 'staff', recipient_email: null, expires_at: '', is_used: false },
              error: null,
            }
          : { data: { role: state.role }, error: null }
      // ... and the account being managed.
      query.maybeSingle = async () => ({
        data: { role: state.targetRole, removed_at: null, disabled_at: null },
        error: null,
      })
      query.insert = (row: Record<string, unknown>) => {
        state.inviteInserts.push(row)
        return query
      }
      query.update = () => ({ eq: async () => ({ error: null }) })
      return query
    },
    rpc: async (fn: string, args: unknown) => {
      state.rpcCalls.push({ fn, args })
      return { error: null }
    },
    auth: { getUser: async () => ({ data: { user: { id: 'actor-1' } }, error: null }) },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdminClient: () => ({
    from: () => ({ upsert: async () => ({ error: null }) }),
    auth: {
      admin: {
        updateUserById: async () => ({ error: null }),
        createUser: async (input: Record<string, unknown>) => {
          state.createdUsers.push(input)
          return { data: { user: { id: 'new-1', email: input.email } }, error: null }
        },
      },
    },
  }),
}))

const request = (method: string, path: string, body?: unknown) =>
  new Request(`https://app.example.test${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: 'https://app.example.test', host: 'app.example.test' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

beforeEach(() => {
  Object.assign(state, {
    role: 'moderator',
    targetRole: 'staff',
    rpcCalls: [],
    inviteInserts: [],
    inviteRoleFilter: null,
    createdUsers: [],
  })
})

describe('users and roles, as a moderator', () => {
  it('approves a pending sign-up as staff', async () => {
    state.targetRole = 'pending'
    const { PATCH } = await import('@/app/api/admin/users/route')
    const response = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, role: 'staff' }))
    expect(response.status).toBe(200)
    expect(state.rpcCalls).toContainEqual({
      fn: 'admin_change_profile_role',
      args: { p_user_id: targetId, p_role: 'staff' },
    })
  })

  it('limits a staff member to their assigned courses through the database check', async () => {
    const { PATCH } = await import('@/app/api/admin/users/route')
    const response = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, courseScope: 'assigned' }))
    expect(response.status).toBe(200)
    expect(state.rpcCalls).toEqual([
      { fn: 'admin_set_course_scope', args: { p_user_id: targetId, p_scope: 'assigned' } },
    ])
  })

  it('refuses an unknown course access value', async () => {
    const { PATCH } = await import('@/app/api/admin/users/route')
    const response = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, courseScope: 'some' }))
    expect(response.status).toBe(400)
    expect(state.rpcCalls).toEqual([])
  })

  it.each(['admin', 'moderator'])('cannot make anyone %s', async (role) => {
    const { PATCH } = await import('@/app/api/admin/users/route')
    const response = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, role }))
    expect(response.status).toBe(403)
    expect(state.rpcCalls).toEqual([])
  })

  it.each(['admin', 'moderator'])('cannot edit, demote or disable a %s', async (targetRole) => {
    state.targetRole = targetRole
    const { PATCH, DELETE } = await import('@/app/api/admin/users/route')
    const edit = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, fullName: 'Renamed' }))
    const scope = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, courseScope: 'assigned' }))
    const demote = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, role: 'staff' }))
    const disable = await DELETE(request('DELETE', `/api/admin/users?userId=${targetId}`))
    expect([edit.status, scope.status, demote.status, disable.status]).toEqual([403, 403, 403, 403])
    expect(state.rpcCalls).toEqual([])
  })

  it('creates staff logins but not admin ones', async () => {
    const { POST } = await import('@/app/api/admin/users/route')
    const admin = await POST(
      request('POST', '/api/admin/users', {
        email: 'a@example.test',
        fullName: 'A',
        role: 'admin',
        password: 'Passw0rd!',
      }),
    )
    expect(admin.status).toBe(403)
    const staff = await POST(
      request('POST', '/api/admin/users', {
        email: 's@example.test',
        fullName: 'S',
        role: 'staff',
        password: 'Passw0rd!',
      }),
    )
    expect(staff.status).toBe(200)
    expect(state.createdUsers.map((user) => user.email)).toEqual(['s@example.test'])
  })

  it('cannot remove anyone permanently', async () => {
    const { POST } = await import('@/app/api/admin/users/remove/route')
    const response = await POST(request('POST', '/api/admin/users/remove', { userId: targetId }))
    expect(response.status).toBe(403)
  })

  it('cannot read the audit log', async () => {
    const { GET } = await import('@/app/api/admin/audit/route')
    expect((await GET(request('GET', '/api/admin/audit'))).status).toBe(403)
  })
})

describe('invite codes, as a moderator', () => {
  it('creates staff codes only', async () => {
    const { POST } = await import('@/app/api/admin/invite-codes/route')
    const admin = await POST(request('POST', '/api/admin/invite-codes', { role: 'admin' }))
    const moderator = await POST(request('POST', '/api/admin/invite-codes', { role: 'moderator' }))
    expect([admin.status, moderator.status]).toEqual([403, 403])
    const staff = await POST(request('POST', '/api/admin/invite-codes', { role: 'staff' }))
    expect(staff.status).toBe(200)
    expect(state.inviteInserts.map((row) => row.role)).toEqual(['staff'])
    expect(String(state.inviteInserts[0]!.code)).toMatch(/^STAFF-/)
  })

  it('lists staff codes only: an unused admin code would let them sign up as an admin', async () => {
    const { GET } = await import('@/app/api/admin/invite-codes/route')
    expect((await GET(request('GET', '/api/admin/invite-codes'))).status).toBe(200)
    expect(state.inviteRoleFilter).toEqual({ column: 'role', values: ['staff', 'pending'] })
  })
})

describe('as an admin', () => {
  beforeEach(() => {
    state.role = 'admin'
  })

  it('makes a staff member a moderator', async () => {
    const { PATCH } = await import('@/app/api/admin/users/route')
    const response = await PATCH(request('PATCH', '/api/admin/users', { userId: targetId, role: 'moderator' }))
    expect(response.status).toBe(200)
    expect(state.rpcCalls).toContainEqual({
      fn: 'admin_change_profile_role',
      args: { p_user_id: targetId, p_role: 'moderator' },
    })
  })

  it('creates moderator invite codes', async () => {
    const { POST } = await import('@/app/api/admin/invite-codes/route')
    const response = await POST(request('POST', '/api/admin/invite-codes', { role: 'moderator' }))
    expect(response.status).toBe(200)
    expect(String(state.inviteInserts[0]!.code)).toMatch(/^MOD-/)
  })
})

describe('as staff', () => {
  it('cannot open users and roles at all', async () => {
    state.role = 'staff'
    const { GET } = await import('@/app/api/admin/users/route')
    expect((await GET(request('GET', '/api/admin/users'))).status).toBe(403)
  })
})
