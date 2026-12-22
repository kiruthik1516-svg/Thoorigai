import { describe, expect, it, vi } from 'vitest'

const captureError = vi.hoisted(() => vi.fn())
vi.mock('@/lib/errorReporting', () => ({ captureError }))

import { listCertificates, listPayments, listStudents, paymentFromRow, studentFromRow } from './server-data'

type QueryResult = { data?: any; error?: any; count?: number | null }
function clientWith(results: Record<string, QueryResult[]>) {
  const inserted: unknown[] = []
  const queries: Record<string, any>[] = []
  const client = {
    rpc(name: string) {
      return this.from(name)
    },
    from(table: string) {
      const result = (results[table] ?? []).shift() ?? { data: [], error: null, count: 0 }
      const query: any = {}
      for (const method of [
        'select',
        'eq',
        'gt',
        'gte',
        'lt',
        'lte',
        'not',
        'is',
        'or',
        'in',
        'order',
        'range',
        'limit',
      ])
        query[method] = vi.fn(() => query)
      queries.push(query)
      query.insert = vi.fn((row) => {
        inserted.push(row)
        return query
      })
      query.single = vi.fn(async () => result)
      query.then = (resolve: (value: QueryResult) => unknown, reject: (error: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject)
      return query
    },
  }
  return { client: client as any, inserted, queries }
}

describe('server data mapping and pagination', () => {
  it('maps student paise values, status, optional details and unknown gender', () => {
    expect(
      studentFromRow({
        register_id: 4,
        name: 'Asha',
        course: 'Web',
        batch: '2026',
        total: 10001,
        paid: 10001,
        gender: 'Other',
        phone: null,
        knowledge_tags: ['JS'],
        city: 'Tuticorin',
      }),
    ).toMatchObject({
      registerId: 4,
      total: 100.01,
      paid: 100.01,
      status: 'Fully Paid',
      gender: undefined,
      phone: '',
      knowledgeTags: ['JS'],
      city: 'Tuticorin',
    })
    expect(
      studentFromRow({
        register_id: 5,
        name: 'Bala',
        course: 'AI',
        batch: '2026',
        total: 10000,
        paid: 0,
        gender: 'Female',
        dob: '2000-01-01',
        alt_phone: '9',
        marital_status: 'Single',
        email: 'a@b.test',
        country: 'India',
        state: 'TN',
        area: 'North',
        lead_source: 'Walk-in',
        comments: 'note',
      }),
    ).toMatchObject({
      status: 'Pending',
      gender: 'Female',
      dob: '2000-01-01',
      altPhone: '9',
      maritalStatus: 'Single',
      email: 'a@b.test',
      country: 'India',
      state: 'TN',
      area: 'North',
      studentSource: 'Walk-in',
      comments: 'note',
    })
  })

  it('maps payment aliases, defaults and optional GST details', () => {
    expect(
      paymentFromRow({
        id: 1,
        method: 'Cash',
        amount: 10050,
        date: '2026-01-01',
        student_id: 42,
        student: 'Asha',
        invoice: null,
      }),
    ).toMatchObject({ id: '1', amount: 100.5, studentId: 42, student: 'Asha', invoice: '' })
    expect(
      paymentFromRow({
        id: 2,
        method: 'UPI',
        amount: 10000,
        payment_date: '2026-01-01',
        student_register_id: 7,
        gstRate: 5,
        cgst: 250,
        sgst: 250,
        transaction_id: 'tx',
        custom_note: 'note',
        verification_code: 'v',
      }),
    ).toMatchObject({
      amount: 100,
      gstRate: 5,
      cgst: 2.5,
      sgst: 2.5,
      transactionId: 'tx',
      customNote: 'note',
      verification_code: 'v',
    })
  })

  it('reads the ways a payment was made, in order, amounts in rupees', () => {
    const split = paymentFromRow({
      id: 3,
      method: 'Split',
      amount: 600000,
      payment_date: '2026-01-01',
      student_register_id: 7,
      payment_parts: [
        { position: 2, method: 'UPI', amount: 300000, transaction_id: 'UTR-900' },
        { position: 1, method: 'Cash', amount: 300000, transaction_id: null },
      ],
    })
    expect(split.method).toBe('Split')
    expect(split.parts).toEqual([
      { method: 'Cash', amount: 3000 },
      { method: 'UPI', amount: 3000, transactionId: 'UTR-900' },
    ])
    // Selected without the parts (or none stored): nothing to read.
    expect(paymentFromRow({ id: 4, method: 'Cash', amount: 100, student_register_id: 7 }).parts).toBeUndefined()
    expect(
      paymentFromRow({ id: 5, method: 'Cash', amount: 100, student_register_id: 7, payment_parts: [] }).parts,
    ).toBe(undefined)
  })

  it('lists and searches students with pagination, sanitization and numeric register IDs', async () => {
    const fixture = clientWith({
      students: [
        { data: [{ register_id: 20, name: 'Asha', course: 'Web', batch: '2026', total: 10000, paid: 0 }], count: 1 },
      ],
    })
    await expect(
      listStudents(fixture.client, { page: 2, pageSize: 10, search: ' 20 ', direction: 'asc' }),
    ).resolves.toMatchObject({ page: 2, pageSize: 10, totalCount: 1, data: [{ registerId: 20 }] })
    await expect(listStudents(fixture.client, { page: 0 })).rejects.toThrow('Page must be a positive integer.')
    const errorClient = clientWith({ students: [{ error: new Error('students unavailable') }] })
    await expect(listStudents(errorClient.client)).rejects.toThrow('students unavailable')
  })

  it('leaves ended batches out of the current list and counts them', async () => {
    const fixture = clientWith({
      students: [
        { data: [{ register_id: 1, name: 'Asha', course: 'Web', batch: '2026', total: 1, paid: 0 }], count: 1 },
        { data: [], count: 12 },
      ],
    })
    const result = await listStudents(fixture.client, { batchStatus: 'current', today: '2026-12-09' })
    expect(result).toMatchObject({ totalCount: 1, endedHidden: 12 })
    const [list, ended] = fixture.queries
    // Not ended: no end date, or one on or after today minus the 7 day grace period.
    expect(list.or).toHaveBeenCalledWith('batch_end_date.is.null,batch_end_date.gte.2026-12-02')
    expect(list.lt).not.toHaveBeenCalled()
    expect(ended.lt).toHaveBeenCalledWith('batch_end_date', '2026-12-02')
  })

  it('lists as eligible only finished, paid-up students who hold no certificate', async () => {
    const fixture = clientWith({
      certificates: [{ data: [{ student_id: 'held-1' }] }],
      manager_students: [{ data: [], count: 0 }],
    })
    await listStudents(fixture.client, { certificate: 'eligible', withFees: true, today: '2026-12-16' })
    const list = fixture.queries[1]
    expect(list.eq).toHaveBeenCalledWith('status', 'Fully Paid')
    expect(list.lt).toHaveBeenCalledWith('batch_end_date', '2026-12-16')
    expect(list.not).toHaveBeenCalledWith('id', 'in', '(held-1)')
  })

  it('lists only running, upcoming or ended batches when asked', async () => {
    const running = clientWith({
      students: [
        { data: [], count: 0 },
        { data: [], count: 0 },
      ],
    })
    await listStudents(running.client, { batchStatus: 'running', today: '2026-12-09' })
    expect(running.queries[0].lte).toHaveBeenCalledWith('batch_start_date', '2026-12-09')

    const upcoming = clientWith({
      students: [
        { data: [], count: 0 },
        { data: [], count: 0 },
      ],
    })
    await listStudents(upcoming.client, { batchStatus: 'upcoming', today: '2026-12-09' })
    expect(upcoming.queries[0].gt).toHaveBeenCalledWith('batch_start_date', '2026-12-09')

    const ended = clientWith({ students: [{ data: [], count: 3 }] })
    const result = await listStudents(ended.client, { batchStatus: 'ended', today: '2026-12-09' })
    expect(ended.queries).toHaveLength(1)
    expect(ended.queries[0].lt).toHaveBeenCalledWith('batch_end_date', '2026-12-02')
    expect(result.endedHidden).toBe(0)
  })

  it('limits the list and the ended count to the given courses', async () => {
    const fixture = clientWith({
      students: [
        { data: [], count: 0 },
        { data: [], count: 0 },
      ],
    })
    await listStudents(fixture.client, { onlyCourses: ['Web', 'AI'], batchStatus: 'running', today: '2026-12-09' })
    for (const query of fixture.queries) expect(query.in).toHaveBeenCalledWith('course', ['Web', 'AI'])
  })

  it('lists everyone, ended or not, without a batch status', async () => {
    const fixture = clientWith({ students: [{ data: [], count: 5 }] })
    const result = await listStudents(fixture.client)
    expect(fixture.queries).toHaveLength(1)
    expect(fixture.queries[0].lt).not.toHaveBeenCalled()
    expect(fixture.queries[0].or).not.toHaveBeenCalled()
    expect(result).toMatchObject({ totalCount: 5, endedHidden: 0 })
  })

  it('maps the batch end date', () => {
    expect(
      studentFromRow({ register_id: 9, name: 'Ravi', course: 'AI', batch: 'B', batch_end_date: '2027-03-21' }),
    ).toMatchObject({ batchEndDate: '2027-03-21' })
    expect(studentFromRow({ register_id: 9, name: 'Ravi', course: 'AI', batch: 'B' }).batchEndDate).toBeUndefined()
  })

  it('lists payments, applies filters, resolves invoice verification and propagates query errors', async () => {
    const fixture = clientWith({
      payments: [
        {
          data: [
            {
              id: 1,
              amount: 2500,
              method: 'UPI',
              invoice: 'INV-1',
              payment_date: '2026-01-01',
              student_register_id: 9,
              students: [{ name: 'Asha' }],
            },
          ],
          count: 1,
        },
      ],
      students: [{ data: [{ register_id: 9 }] }],
      verifiable_documents: [{ data: [{ reference_id: '1', verification_code: 'verify-1' }] }],
    })
    await expect(
      listPayments(fixture.client, { search: 'Asha', studentId: 9, date: '2026-01-01', page: 1 }),
    ).resolves.toMatchObject({ totalCount: 1, data: [{ student: 'Asha', amount: 25, verification_code: 'verify-1' }] })
    const rangeFixture = clientWith({
      payments: [{ data: [{ id: 2, amount: 5000, invoice: 'INV-2', payment_date: '2026-01-15' }], count: 1 }],
      verifiable_documents: [{ data: [] }],
    })
    await expect(
      listPayments(rangeFixture.client, { startDate: '2026-01-01', endDate: '2026-01-31', page: 1 }),
    ).resolves.toMatchObject({ totalCount: 1 })
    const empty = clientWith({ payments: [{ data: [], count: null }] })
    await expect(listPayments(empty.client)).resolves.toMatchObject({ count: 0, totalCount: 0, data: [] })
    const broken = clientWith({ payments: [{ error: new Error('payment query') }] })
    await expect(listPayments(broken.client)).rejects.toThrow('payment query')
    const docError = clientWith({
      payments: [{ data: [{ id: 1 }], count: 1 }],
      verifiable_documents: [{ error: new Error('document query') }],
    })
    await expect(listPayments(docError.client)).rejects.toThrow('document query')
  })

  it('lists certificates with verification codes, reports failures and inserts a certificate', async () => {
    const fixture = clientWith({
      certificates: [{ data: [{ id: 'c1', certificate_id: 'CERT-1' }], count: 1 }],
      verifiable_documents: [{ data: [{ reference_id: 'c1', verification_code: 'verify-c1' }] }],
    })
    await expect(listCertificates(fixture.client, { search: 'CERT-1', sort: 'student_name' })).resolves.toMatchObject({
      totalCount: 1,
      data: [{ verification_code: 'verify-c1' }],
    })
    const failed = clientWith({ certificates: [{ error: new Error('certificate query') }] })
    await expect(listCertificates(failed.client)).rejects.toThrow('certificate query')
    expect(captureError).toHaveBeenCalledOnce()
  })
})

describe('likePattern (F-36)', () => {
  it('wraps text in wildcards and escapes LIKE metacharacters', async () => {
    const { likePattern } = await import('./server-data')
    expect(likePattern('Web Dev')).toBe('%Web Dev%')
    expect(likePattern('100%_off\\x')).toBe('%100\\%\\_off\\\\x%')
  })
})
