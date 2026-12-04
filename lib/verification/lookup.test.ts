import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  events: [] as Array<{ name: string; data: unknown }>,
  captured: [] as unknown[],
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/env', () => ({
  clientEnv: { NEXT_PUBLIC_APP_URL: 'https://app.test', NEXT_PUBLIC_VERIFY_BASE_URL: 'https://verify.test' },
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: mocks.rpc }) }))
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn() },
  logProductEvent: (name: string, _requestId: string, data: unknown) => mocks.events.push({ name, data }),
}))
vi.mock('@sentry/nextjs', () => ({ captureException: (error: unknown) => mocks.captured.push(error) }))

import { lookupCredential } from './lookup'

describe('lookupCredential', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.events.length = 0
    mocks.captured.length = 0
  })

  it('rejects a malformed code without calling the database', async () => {
    await expect(lookupCredential('bad code!')).resolves.toEqual({ status: 'invalid' })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.events).toEqual([{ name: 'verification_hit', data: { valid: false } }])
  })

  it('returns a valid credential from the exact-match function', async () => {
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
    expect(credential).toMatchObject({ status: 'valid', holderName: 'Asha Kumar', code: 'ValidCode01' })
    expect(mocks.events).toEqual([{ name: 'verification_hit', data: { valid: true } }])
  })

  it('treats an Invalid row as invalid', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ status: 'Invalid' }], error: null })
    await expect(lookupCredential('UnknownCode1')).resolves.toEqual({ status: 'invalid' })
  })

  it('reports an outage as unavailable, never as invalid', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('connection refused') })
    await expect(lookupCredential('OutageCode1')).resolves.toEqual({ status: 'unavailable' })
    expect(mocks.captured).toHaveLength(1)
  })
})
