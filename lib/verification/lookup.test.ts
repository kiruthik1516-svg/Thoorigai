import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  createClient: vi.fn(),
  cacheOptions: [] as Array<{ keyParts: string[]; options: { tags?: string[]; revalidate?: number } }>,
  revalidateTag: vi.fn(),
  events: [] as Array<{ name: string; data: unknown }>,
  captured: [] as unknown[],
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({
  // Pass-through: the tests check what is cached and with which options, not Next's cache itself.
  unstable_cache: (fn: unknown, keyParts: string[], options: { tags?: string[]; revalidate?: number }) => {
    mocks.cacheOptions.push({ keyParts, options })
    return fn
  },
  revalidateTag: mocks.revalidateTag,
}))
vi.mock('@/lib/env', () => ({
  clientEnv: {
    NEXT_PUBLIC_APP_URL: 'https://app.test',
    NEXT_PUBLIC_VERIFY_BASE_URL: 'https://verify.test',
    NEXT_PUBLIC_SUPABASE_URL: 'https://db.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-key',
  },
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => {
    mocks.createClient(...args)
    return { rpc: mocks.rpc }
  },
}))
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn() },
  logProductEvent: (name: string, _requestId: string, data: unknown) => mocks.events.push({ name, data }),
}))
vi.mock('@sentry/nextjs', () => ({ captureException: (error: unknown) => mocks.captured.push(error) }))

import { CREDENTIAL_CACHE_SECONDS, lookupCredential, lookupInvoiceSheet } from './lookup'
import { forgetCachedCredentials } from './invalidate'
import { CREDENTIALS_CACHE_TAG } from './cache-tag'

describe('lookupCredential', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.createClient.mockReset()
    mocks.events.length = 0
    mocks.captured.length = 0
  })

  it('caches lookups under the shared tag, for a bounded time, keyed to the function version', () => {
    expect(mocks.cacheOptions).toEqual([
      {
        keyParts: ['public-verify-document', '20261205120000'],
        options: { tags: [CREDENTIALS_CACHE_TAG], revalidate: CREDENTIAL_CACHE_SECONDS },
      },
      {
        keyParts: ['public-verify-invoice', '20261226120000'],
        options: { tags: [CREDENTIALS_CACHE_TAG], revalidate: CREDENTIAL_CACHE_SECONDS },
      },
    ])
    expect(CREDENTIAL_CACHE_SECONDS).toBeLessThanOrEqual(300)
  })

  it('rejects a malformed code without calling the database', async () => {
    await expect(lookupCredential('bad code!')).resolves.toEqual({ status: 'invalid' })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.events).toEqual([{ name: 'verification_hit', data: { valid: false } }])
  })

  it('returns a valid credential, looked up without a session', async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        {
          status: 'Valid',
          document_type: 'certificate',
          student_name: 'Asha Kumar',
          course_name: 'Python',
          issue_date: '2026-11-30',
          credential_id: 'TAI-2026-0001',
        },
      ],
      error: null,
    })
    const credential = await lookupCredential('ValidCode01')
    expect(mocks.rpc).toHaveBeenCalledWith('public_verify_document', { p_code: 'ValidCode01' })
    expect(mocks.createClient).toHaveBeenCalledWith('https://db.test', 'publishable-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    expect(credential).toMatchObject({ status: 'valid', holderName: 'Asha Kumar', code: 'ValidCode01' })
    expect(mocks.events).toEqual([{ name: 'verification_hit', data: { valid: true } }])
  })

  it('treats an Invalid row, or no row, as invalid', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ status: 'Invalid' }], error: null })
    await expect(lookupCredential('UnknownCode1')).resolves.toEqual({ status: 'invalid' })
    mocks.rpc.mockResolvedValue({ data: [], error: null })
    await expect(lookupCredential('UnknownCode2')).resolves.toEqual({ status: 'invalid' })
  })

  it('reports an outage as unavailable, never as invalid (and the error is not cached)', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('connection refused') })
    await expect(lookupCredential('OutageCode1')).resolves.toEqual({ status: 'unavailable' })
    expect(mocks.captured).toHaveLength(1)
  })
})

describe('lookupInvoiceSheet', () => {
  beforeEach(() => mocks.rpc.mockReset())

  it('gives nothing for a code with no invoice, or when the records cannot be read', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await expect(lookupInvoiceSheet('UnknownCode1')).resolves.toBeNull()
    expect(mocks.rpc).toHaveBeenCalledWith('public_verify_invoice', { p_code: 'UnknownCode1' })

    mocks.rpc.mockResolvedValue({ data: null, error: new Error('connection refused') })
    await expect(lookupInvoiceSheet('OutageCode1')).resolves.toBeNull()
  })
})

describe('forgetCachedCredentials', () => {
  it('expires the shared tag at once, so no visitor sees a revoked credential as valid', () => {
    forgetCachedCredentials()
    expect(mocks.revalidateTag).toHaveBeenCalledWith(CREDENTIALS_CACHE_TAG, { expire: 0 })
  })
})
