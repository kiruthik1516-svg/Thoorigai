import { createHmac } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const requiredEnv = ['SUPABASE_TEST_URL', 'SUPABASE_TEST_PUBLISHABLE_KEY', 'SUPABASE_TEST_SERVICE_ROLE_KEY'] as const
const shouldSkip = requiredEnv.some((name) => !process.env[name])

/** The 6-digit code an authenticator app would show right now (RFC 6238). */
function totp(base32Secret: string, now = Date.now()) {
  const bits = [...base32Secret.replace(/=+$/, '')]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c.toUpperCase()).toString(2).padStart(5, '0'))
    .join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)))
  const hash = createHmac('sha1', key).update(counter).digest()
  const offset = hash[hash.length - 1]! & 0xf
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

describe.skipIf(shouldSkip)('multi-factor sign-in (local Supabase)', () => {
  const email = `mfa-${Date.now()}@example.test`
  const password = 'Mfa-Integration-2026!'
  let admin: SupabaseClient
  let userId = ''

  const signIn = async () => {
    const client = createClient(process.env.SUPABASE_TEST_URL!, process.env.SUPABASE_TEST_PUBLISHABLE_KEY!, {
      auth: { persistSession: false },
    })
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw error
    return client
  }

  beforeAll(async () => {
    admin = createClient(process.env.SUPABASE_TEST_URL!, process.env.SUPABASE_TEST_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    })
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userId = data.user.id
    const { error: profileError } = await admin
      .from('profiles')
      .upsert({ id: userId, role: 'admin', full_name: 'MFA integration' })
    if (profileError) throw profileError
  })

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId)
  })

  it('locks a password-only session out of the data once an authenticator is set up', async () => {
    const first = await signIn()
    const before = await first.from('courses').select('id').limit(1)
    expect(before.error).toBeNull()

    const { data: factor, error: enrolError } = await first.auth.mfa.enroll({ factorType: 'totp' })
    if (enrolError) throw enrolError
    const { error: verifyError } = await first.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totp(factor.totp.secret),
    })
    expect(verifyError).toBeNull()
    expect((await first.from('courses').select('id').limit(1)).error).toBeNull()

    // Someone who has only the password.
    const passwordOnly = await signIn()
    expect((await passwordOnly.from('courses').select('id').limit(1)).error?.code).toBe('42501')
    expect((await passwordOnly.rpc('manager_students')).error?.code).toBe('42501')
    const own = await passwordOnly.from('profiles').select('id')
    expect(own.error).toBeNull()
    expect(own.data).toEqual([{ id: userId }])
  })
})
