import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// The handler is called directly: signing in and role checks are covered by the withApi tests.
vi.mock('@/lib/http/handler', () => ({
  withApi: (_options: unknown, handler: unknown) => handler,
}))

import { GET } from '@/app/api/team/route'

type Handler = (context: Record<string, unknown>) => Promise<Response>

const rpc = vi.fn()
const call = () => (GET as unknown as Handler)({ supabase: { rpc }, user: { id: 'u-me' } })

describe('GET /api/team', () => {
  beforeEach(() => rpc.mockReset())

  it('returns the team from the database function, with who is asking', async () => {
    rpc.mockResolvedValue({
      data: [
        { id: 'u-b', full_name: 'Priya Raman', role: 'staff' },
        { id: 'u-a', full_name: 'Wilson Jebaseelan', role: 'admin' },
        { id: 'u-x', full_name: 'Waiting', role: 'pending' },
      ],
      error: null,
    })
    const res = await call()
    expect(rpc).toHaveBeenCalledWith('team_directory')
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await res.json()).toEqual({
      data: {
        people: [
          { id: 'u-b', name: 'Priya Raman', role: 'staff' },
          { id: 'u-a', name: 'Wilson Jebaseelan', role: 'admin' },
        ],
        me: 'u-me',
      },
    })
  })

  it('answers an empty team when there is nobody', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await (await call()).json()).toEqual({ data: { people: [], me: 'u-me' } })
  })

  it('fails without leaking the database error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'relation "profiles" exploded', code: 'XX000' } })
    const res = await call()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('exploded')
  })
})
