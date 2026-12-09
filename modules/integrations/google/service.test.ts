import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  refreshAccessToken: vi.fn(),
  revokeToken: vi.fn(),
  maybeSingle: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdminClient: () => ({ rpc: mocks.rpc }) }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => ({ select: () => ({ maybeSingle: mocks.maybeSingle }) }) }),
}))
vi.mock('./config', () => ({
  getOAuthClient: () => ({ clientId: 'id', clientSecret: 'secret', redirectUri: 'https://app.test/cb' }),
}))
vi.mock('./oauth', () => ({ refreshAccessToken: mocks.refreshAccessToken, revokeToken: mocks.revokeToken }))

import {
  checkGoogleConnection,
  disconnectGoogle,
  forgetAccessToken,
  getGoogleAccessToken,
  getGoogleConnection,
  saveGoogleConnection,
} from './service'
import { GoogleReconnectError } from './errors'

beforeEach(() => {
  vi.resetAllMocks()
  forgetAccessToken()
  vi.unstubAllGlobals()
})

describe('getGoogleAccessToken', () => {
  it('refreshes from the saved login and reuses the token until it is nearly out of date', async () => {
    mocks.rpc.mockResolvedValue({ data: 'refresh-token', error: null })
    mocks.refreshAccessToken.mockResolvedValue({ accessToken: 'at-1', expiresInSeconds: 3600 })

    await expect(getGoogleAccessToken(1_000)).resolves.toBe('at-1')
    await expect(getGoogleAccessToken(2_000)).resolves.toBe('at-1')
    expect(mocks.refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(mocks.refreshAccessToken).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'id' }), 'refresh-token')

    mocks.refreshAccessToken.mockResolvedValue({ accessToken: 'at-2', expiresInSeconds: 3600 })
    await expect(getGoogleAccessToken(1_000 + 3600 * 1000)).resolves.toBe('at-2')
  })

  it('asks for a connection when none is saved', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await expect(getGoogleAccessToken()).rejects.toBeInstanceOf(GoogleReconnectError)
    expect(mocks.refreshAccessToken).not.toHaveBeenCalled()
  })

  it('marks the connection when Google refuses the login', async () => {
    mocks.rpc.mockResolvedValue({ data: 'refresh-token', error: null })
    mocks.refreshAccessToken.mockRejectedValue(new GoogleReconnectError())
    await expect(getGoogleAccessToken()).rejects.toBeInstanceOf(GoogleReconnectError)
    expect(mocks.rpc).toHaveBeenCalledWith(
      'google_mark_status',
      expect.objectContaining({ p_status: 'needs_reconnect' }),
    )
  })
})

describe('checkGoogleConnection', () => {
  const driveAnswer = {
    user: { emailAddress: 'master@example.com' },
    storageQuota: { limit: '16106127360', usage: '1073741824' },
  }

  it('records a good check and reports storage', async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'google_refresh_token' ? 'rt' : null,
      error: null,
    }))
    mocks.refreshAccessToken.mockResolvedValue({ accessToken: 'at', expiresInSeconds: 3600 })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(driveAnswer), { status: 200 })),
    )

    await expect(checkGoogleConnection()).resolves.toEqual({
      email: 'master@example.com',
      storage: { usedBytes: 1073741824, limitBytes: 16106127360 },
    })
    expect(mocks.rpc).toHaveBeenCalledWith('google_mark_status', { p_status: 'connected' })
  })

  it('marks the connection when Drive says the token is no good', async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'google_refresh_token' ? 'rt' : null,
      error: null,
    }))
    mocks.refreshAccessToken.mockResolvedValue({ accessToken: 'at', expiresInSeconds: 3600 })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 401 })),
    )

    await expect(checkGoogleConnection()).rejects.toBeInstanceOf(GoogleReconnectError)
    expect(mocks.rpc).toHaveBeenCalledWith(
      'google_mark_status',
      expect.objectContaining({ p_status: 'needs_reconnect' }),
    )
  })
})

describe('saveGoogleConnection', () => {
  it('stores the account and token through the vault function', async () => {
    mocks.rpc.mockResolvedValue({ data: 'secret-id', error: null })
    await saveGoogleConnection({ email: 'm@x.com', scopes: ['drive'], refreshToken: 'rt' }, 'admin-1')
    expect(mocks.rpc).toHaveBeenCalledWith('google_save_connection', {
      p_account_email: 'm@x.com',
      p_scopes: ['drive'],
      p_refresh_token: 'rt',
      p_connected_by: 'admin-1',
    })
  })
})

describe('disconnectGoogle', () => {
  it('revokes at Google, then deletes the saved login', async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'google_refresh_token' ? 'rt' : null,
      error: null,
    }))
    mocks.revokeToken.mockResolvedValue(true)
    await disconnectGoogle('admin-1')
    expect(mocks.revokeToken).toHaveBeenCalledWith('rt')
    expect(mocks.rpc).toHaveBeenCalledWith('google_disconnect')
  })

  it('still disconnects when Google cannot be reached', async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'google_refresh_token' ? 'rt' : null,
      error: null,
    }))
    mocks.revokeToken.mockResolvedValue(false)
    await expect(disconnectGoogle('admin-1')).resolves.toBeUndefined()
    expect(mocks.rpc).toHaveBeenCalledWith('google_disconnect')
  })
})

describe('getGoogleConnection', () => {
  it('maps the row and never exposes a token', async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        account_email: 'm@x.com',
        scopes: ['drive'],
        status: 'needs_reconnect',
        last_error: 'invalid_grant',
        last_checked_at: '2026-12-09T10:00:00Z',
        connected_at: '2026-12-01T10:00:00Z',
      },
      error: null,
    })
    const connection = await getGoogleConnection()
    expect(connection).toMatchObject({ accountEmail: 'm@x.com', status: 'needs_reconnect', lastError: 'invalid_grant' })
    expect(JSON.stringify(connection)).not.toMatch(/token/i)
  })

  it('is null when nothing is connected', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null })
    await expect(getGoogleConnection()).resolves.toBeNull()
  })
})
