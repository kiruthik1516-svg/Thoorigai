import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import type { SupabaseClient } from '@supabase/supabase-js'
import { recordPaymentAtomic, type AtomicPaymentInput } from './repository'

const base: AtomicPaymentInput = {
  key: 'k1',
  hash: 'h'.repeat(64),
  studentRegisterId: 7,
  amountPaise: 600000,
  method: 'UPI',
  date: '2026-12-22',
  transactionId: null,
  customNote: null,
  paymentType: null,
  verificationCode: 'code-1',
}

function clientReturning(data: unknown, error: unknown = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error })
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

describe('recordPaymentAtomic', () => {
  it('leaves p_parts out of an ordinary payment, so it works while the database is a version behind', async () => {
    const { client, rpc } = clientReturning({ payment: {}, student: {}, verification_code: 'code-1' })
    await recordPaymentAtomic(client, base)
    await recordPaymentAtomic(client, { ...base, parts: null })
    await recordPaymentAtomic(client, { ...base, parts: [] })
    for (const call of rpc.mock.calls) {
      expect(call[0]).toBe('record_payment_idempotent')
      expect(call[1]).not.toHaveProperty('p_parts')
    }
  })

  it('sends the parts of a split payment as they are', async () => {
    const { client, rpc } = clientReturning({ payment: {}, student: {}, verification_code: 'code-1' })
    const parts = [
      { method: 'Cash', amount: 300000, transaction_id: null },
      { method: 'UPI', amount: 300000, transaction_id: 'UTR-1' },
    ]
    await recordPaymentAtomic(client, { ...base, method: 'Split', parts })
    expect(rpc).toHaveBeenCalledWith(
      'record_payment_idempotent',
      expect.objectContaining({ p_amount: 600000, p_parts: parts, p_student_register_id: 7 }),
    )
  })

  it('throws the database error', async () => {
    const { client } = clientReturning(null, new Error('PAYMENT_PARTS_MISMATCH'))
    await expect(recordPaymentAtomic(client, base)).rejects.toThrow('PAYMENT_PARTS_MISMATCH')
  })
})
