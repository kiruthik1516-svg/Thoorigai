import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  role: 'staff',
  rows: {} as Record<string, unknown>,
  paymentCount: 0,
  countError: false,
  listPayments: vi.fn(),
  paymentFromRow: vi.fn(),
  recordPaymentAtomic: vi.fn(),
  getCurrentProfile: vi.fn(),
  rpcSpy: vi.fn(),
  rpcResult: { data: null, error: null } as { data: unknown; error: null | { code?: string; message: string } },
  createNotification: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc(name: string, args: unknown) {
      mocks.rpcSpy(name, args)
      // manager_students() is read like a table (fees are not readable from students itself).
      if (name === 'manager_students') return this.from(name)
      return Promise.resolve(mocks.rpcResult)
    },
    from: (table: string) => {
      const query: any = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: mocks.rows[table] ?? null, error: null }),
        then: (resolve: (v: any) => any, reject: (err: any) => any) => {
          if (mocks.countError) return Promise.reject(new Error('count error')).then(resolve, reject)
          return Promise.resolve({ count: mocks.paymentCount, data: null, error: null }).then(resolve, reject)
        },
      }
      return query
    },
  }),
}))
vi.mock('@/lib/server-data', () => ({
  listPayments: mocks.listPayments,
  paymentFromRow: mocks.paymentFromRow,
  PAYMENT_PARTS_SELECT: 'payment_parts ( position, method, amount, transaction_id )',
}))
vi.mock('./repository', () => ({ recordPaymentAtomic: mocks.recordPaymentAtomic }))
vi.mock('@/lib/auth/current-profile', () => ({ getCurrentProfile: mocks.getCurrentProfile }))
vi.mock('@/modules/notifications/service', () => ({ createNotification: mocks.createNotification }))

import { cancelPayment, createPayment, getPaymentByInvoice, listPaymentPage } from './service'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/http/errors'

const input = { studentId: 7, amount: 100, method: 'UPI' as const }
const stored = {
  payment: {
    id: 2,
    method: 'UPI',
    payment_date: '2026-09-29',
    amount: 10000,
    invoice: 'TAI-1',
    student_register_id: 7,
    student_id: 's1',
    cgst: 900,
    sgst: 900,
    gst_rate: 18,
    gst_inclusive: false,
    taxable_value: 10000,
    grand_total: 11800,
    payment_type: '3rd Part Fees Payment',
    instance_number: 3,
  },
  student: { name: 'Asha' },
  verification_code: 'v1',
}

describe('payment service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.role = 'admin'
    mocks.rows = {}
    mocks.paymentCount = 0
    mocks.countError = false
    mocks.getCurrentProfile.mockImplementation(async () => ({ id: 'u1', role: mocks.role, fullName: 'Admin' }))
    mocks.listPayments.mockResolvedValue({ data: [], totalCount: 0 })
    mocks.paymentFromRow.mockReturnValue({ invoice: 'TAI-1' })
    mocks.recordPaymentAtomic.mockResolvedValue(stored)
  })

  it('uses safe sorting for payment pages and denies staff access', async () => {
    await expect(
      listPaymentPage({ page: 1, pageSize: 10, search: '', sort: 'bad', direction: 'asc' }),
    ).resolves.toEqual({ data: [], totalCount: 0 })
    expect(mocks.listPayments).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ sort: 'payment_date' }),
    )
    await listPaymentPage({
      page: 1,
      pageSize: 10,
      search: '',
      sort: 'payment_date',
      direction: 'desc',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    })
    expect(mocks.listPayments).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ startDate: '2026-01-01', endDate: '2026-01-31' }),
    )
    mocks.role = 'staff'
    await expect(
      listPaymentPage({ page: 1, pageSize: 10, search: '', sort: 'amount', direction: 'desc' }),
    ).rejects.toThrow('not allowed')
  })

  it('requires an idempotency key and maps a successful transaction', async () => {
    await expect(createPayment(input, null)).rejects.toThrow('Idempotency-Key')
    const payment = await createPayment(input, 'payment-test-1')
    expect(payment).toMatchObject({ id: '2', amount: 100, invoice: 'TAI-1', student: 'Asha', verification_code: 'v1' })
    expect(mocks.recordPaymentAtomic).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ studentRegisterId: 7, amountPaise: 10000, paymentType: null }),
    )
    // F-08: no client tax reaches the database call.
    const args = mocks.recordPaymentAtomic.mock.calls.at(-1)?.[1]
    expect(args).not.toHaveProperty('cgstPaise')
    expect(args).not.toHaveProperty('gstRate')
  })

  it('returns the tax, type and instance decided by the database (F-07, F-16)', async () => {
    const payment = await createPayment({ ...input, paymentType: '  ' }, 'payment-test-2')
    expect(payment).toMatchObject({
      cgst: 9,
      sgst: 9,
      gstInclusive: false,
      taxableValue: 100,
      grandTotal: 118,
      paymentType: '3rd Part Fees Payment',
      instanceNumber: 3,
    })
    expect(mocks.recordPaymentAtomic.mock.calls.at(-1)?.[1]).toMatchObject({ paymentType: null })
    await createPayment({ ...input, paymentType: 'Registration Fees' }, 'payment-test-3')
    expect(mocks.recordPaymentAtomic.mock.calls.at(-1)?.[1]).toMatchObject({ paymentType: 'Registration Fees' })
  })

  it('sends 3,000 cash and 3,000 UPI as one payment and returns both parts', async () => {
    mocks.recordPaymentAtomic.mockResolvedValueOnce({
      ...stored,
      payment: { ...stored.payment, method: 'Split', amount: 600000 },
      parts: [
        { position: 1, method: 'Cash', amount: 300000, transaction_id: null },
        { position: 2, method: 'UPI', amount: 300000, transaction_id: 'UTR-1' },
      ],
    })
    const payment = await createPayment(
      {
        studentId: 7,
        amount: 6000,
        parts: [
          { method: 'Cash', amount: 3000 },
          { method: 'UPI', amount: 3000, transactionId: ' UTR-1 ' },
        ],
      },
      'payment-split-1',
    )
    // One database call, in paise, with the references trimmed; the database decides the method.
    expect(mocks.recordPaymentAtomic).toHaveBeenCalledTimes(1)
    expect(mocks.recordPaymentAtomic).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        amountPaise: 600000,
        method: 'Split',
        transactionId: null,
        parts: [
          { method: 'Cash', amount: 300000, transaction_id: null },
          { method: 'UPI', amount: 300000, transaction_id: 'UTR-1' },
        ],
      }),
    )
    expect(payment).toMatchObject({ method: 'Split', amount: 6000 })
    expect(payment?.parts).toEqual([
      { method: 'Cash', amount: 3000, transactionId: undefined },
      { method: 'UPI', amount: 3000, transactionId: 'UTR-1' },
    ])
  })

  it('sends no parts for an ordinary payment, and a different request is a different idempotency hash', async () => {
    await createPayment(input, 'payment-single-1')
    expect(mocks.recordPaymentAtomic.mock.calls.at(-1)?.[1]).toMatchObject({ method: 'UPI', parts: undefined })
    await createPayment({ studentId: 7, amount: 100, parts: [{ method: 'UPI', amount: 100 }] }, 'payment-single-2')
    expect(mocks.recordPaymentAtomic.mock.calls.at(-2)?.[1].hash).not.toBe(
      mocks.recordPaymentAtomic.mock.calls.at(-1)?.[1].hash,
    )
  })

  it.each([
    ['PAYMENT_PARTS_MISMATCH: the parts add up to 5 but the payment is 6', 'must add up'],
    ['INVALID_PAYMENT_PARTS: send between 1 and 5 parts', 'Check the payment methods'],
  ])('turns the database error %s into a clear message', async (message, expected) => {
    mocks.recordPaymentAtomic.mockRejectedValueOnce(new Error(message))
    await expect(createPayment(input, 'payment-split-err')).rejects.toBeInstanceOf(ValidationError)
    mocks.recordPaymentAtomic.mockRejectedValueOnce(new Error(message))
    await expect(createPayment(input, 'payment-split-err')).rejects.toThrow(expected)
  })

  it.each([
    ['PAYMENT_EXCEEDS_BALANCE', 'exceeds the remaining balance'],
    ['STUDENT_NOT_FOUND', 'Student not found'],
    ['IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key was already used'],
  ])('maps transaction error %s', async (message, expected) => {
    mocks.recordPaymentAtomic.mockRejectedValueOnce(new Error(message))
    await expect(createPayment(input, 'payment-test-1')).rejects.toThrow(expected)
  })

  it('returns null for an unknown invoice and maps its student and verification fields', async () => {
    await expect(getPaymentByInvoice('missing')).resolves.toBeNull()
    mocks.rows.payments = {
      ...stored.payment,
      students: {
        id: 's1',
        register_id: 7,
        name: 'Asha',
        phone: '9',
        course: 'Web',
        batch: '2026',
      },
    }
    mocks.rows.manager_students = { total: 20000, paid: 10000 }
    mocks.rows.verifiable_documents = { verification_code: 'verify-1' }
    await expect(getPaymentByInvoice('TAI-1')).resolves.toEqual({
      payment: { invoice: 'TAI-1' },
      student: {
        id: 's1',
        registerId: 7,
        name: 'Asha',
        phone: '9',
        course: 'Web',
        batch: '2026',
        total: 200,
        paid: 100,
        status: 'Pending',
      },
      balanceAfter: 100,
    })
    expect(mocks.paymentFromRow).toHaveBeenCalledWith(
      expect.objectContaining({ verification_code: 'verify-1', student_name: 'Asha' }),
    )
  })

  it('re-throws unexpected payment RPC errors', async () => {
    mocks.recordPaymentAtomic.mockRejectedValueOnce(new Error('DATABASE_CONNECTION_LOST'))
    await expect(createPayment(input, 'payment-test-err')).rejects.toThrow('DATABASE_CONNECTION_LOST')
  })
})

describe('cancelling an invoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.role = 'admin'
    mocks.getCurrentProfile.mockImplementation(async () => ({ id: 'admin-1', role: mocks.role, fullName: 'Admin' }))
    mocks.rpcResult = { data: { payment: { id: 'RCPT-9', invoice: 'TAI/2026/INV000009' } }, error: null }
  })

  it('cancels through the database function and tells the admins', async () => {
    await expect(cancelPayment({ paymentId: 'RCPT-9', reason: 'Entered twice' })).resolves.toEqual({
      cancelled: true,
      paymentId: 'RCPT-9',
      invoice: 'TAI/2026/INV000009',
    })
    expect(mocks.rpcSpy).toHaveBeenCalledWith('admin_cancel_payment', {
      p_payment_id: 'RCPT-9',
      p_reason: 'Entered twice',
    })
    expect(mocks.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientRole: 'admin',
        title: 'Invoice Cancelled',
        link: '/invoices/TAI%2F2026%2FINV000009',
      }),
      'admin-1',
    )
  })

  it('is admin only', async () => {
    mocks.role = 'staff'
    await expect(cancelPayment({ paymentId: 'RCPT-9', reason: 'Entered twice' })).rejects.toBeInstanceOf(ForbiddenError)
    expect(mocks.rpcSpy).not.toHaveBeenCalled()
  })

  it.each([
    ['PAYMENT_NOT_FOUND', undefined, NotFoundError],
    ['PAYMENT_ALREADY_CANCELLED', 'P0001', ConflictError],
    ['CERTIFICATE_ISSUED: revoke the certificate first', 'P0001', ConflictError],
    ['CANCEL_REASON_REQUIRED', '22023', ValidationError],
    ['Only admins can cancel payments', '42501', ForbiddenError],
  ])('turns database error %s into a clear message', async (message, code, expected) => {
    mocks.rpcResult = { data: null, error: { message, code } }
    await expect(cancelPayment({ paymentId: 'RCPT-9', reason: 'Entered twice' })).rejects.toBeInstanceOf(expected)
    expect(mocks.createNotification).not.toHaveBeenCalled()
  })

  it('rejects a payment dated before 2020 with a clear message', async () => {
    mocks.recordPaymentAtomic.mockRejectedValueOnce(
      new Error('new row for relation "payments" violates check constraint "payments_payment_date_from_2020"'),
    )
    await expect(createPayment(input, 'key-1')).rejects.toThrow('The payment date cannot be before 2020')
  })

  it('rejects a payment dated in the future with a clear message', async () => {
    mocks.recordPaymentAtomic.mockRejectedValueOnce(new Error('PAYMENT_DATE_IN_FUTURE'))
    await expect(createPayment(input, 'key-1')).rejects.toBeInstanceOf(ValidationError)
  })
})
