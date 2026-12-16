import { describe, expect, it } from 'vitest'
import type { Student } from '@/lib/types'
import { buildAttentionItems } from './attention'

function student(registerId: number, total: number, paid: number): Student {
  return {
    id: `id-${registerId}`,
    registerId,
    name: `Student ${registerId}`,
    course: 'Full Stack',
    batch: '2026-11-01',
    batchEndDate: '2026-11-30',
    total,
    paid,
    phone: '9000000000',
    status: paid >= total ? 'Fully Paid' : 'Pending',
  }
}

const none = new Set<number>()

describe('buildAttentionItems', () => {
  it('lists students who have paid in full but hold no certificate, newest first', () => {
    const items = buildAttentionItems({
      students: [student(1001, 10000, 10000), student(1002, 10000, 10000), student(1003, 10000, 10000)],
      certifiedRegisterIds: new Set([1002]),
      markedToday: 4,
      lastMarkedDate: '2026-12-04',
      today: '2026-12-04',
    })
    expect(items).toEqual([
      {
        kind: 'certificates',
        count: 2,
        students: [
          { registerId: 1003, name: 'Student 1003', course: 'Full Stack' },
          { registerId: 1001, name: 'Student 1001', course: 'Full Stack' },
        ],
      },
    ])
  })

  it('waits for the course to finish before asking for a certificate', () => {
    const paid = (registerId: number, batchEndDate?: string) => ({
      ...student(registerId, 10000, 10000),
      batchEndDate,
    })
    const items = buildAttentionItems({
      students: [paid(1001, '2026-12-03'), paid(1002, '2026-12-04'), paid(1003, '2027-01-15'), paid(1004)],
      certifiedRegisterIds: none,
      markedToday: 1,
      lastMarkedDate: null,
      today: '2026-12-04',
    })
    expect(items).toMatchObject([{ kind: 'certificates', count: 1, students: [{ registerId: 1001 }] }])
  })

  it('totals what is owed and names the largest balances first', () => {
    const items = buildAttentionItems({
      students: [student(1001, 20000, 5000), student(1002, 10000, 9000), student(1003, 30000, 0)],
      certifiedRegisterIds: none,
      markedToday: 1,
      lastMarkedDate: '2026-12-04',
      today: '2026-12-04',
    })
    expect(items).toEqual([
      {
        kind: 'fees',
        count: 3,
        totalBalance: 46000,
        students: [
          { registerId: 1003, name: 'Student 1003', course: 'Full Stack', balance: 30000 },
          { registerId: 1001, name: 'Student 1001', course: 'Full Stack', balance: 15000 },
          { registerId: 1002, name: 'Student 1002', course: 'Full Stack', balance: 1000 },
        ],
      },
    ])
  })

  it('lists newer students first and keeps every one', () => {
    const students = Array.from({ length: 8 }, (_, i) => student(1001 + i, 10000, 10000))
    const [certificates] = buildAttentionItems({
      students,
      certifiedRegisterIds: none,
      markedToday: 1,
      lastMarkedDate: null,
      today: '2026-12-04',
    })
    expect(certificates).toMatchObject({ kind: 'certificates', count: 8 })
    expect(certificates.kind === 'certificates' && certificates.students.map((s) => s.registerId)).toEqual([
      1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001,
    ])
  })

  it('flags a day with no attendance marked, with the last day that was', () => {
    const items = buildAttentionItems({
      students: [student(1001, 10000, 10000)],
      certifiedRegisterIds: new Set([1001]),
      markedToday: 0,
      lastMarkedDate: '2026-11-28',
      today: '2026-12-04',
    })
    expect(items).toEqual([{ kind: 'attendance', lastMarkedDate: '2026-11-28', daysSinceLastMarked: 6 }])
  })

  it('has nothing to say about an academy with no students', () => {
    expect(
      buildAttentionItems({
        students: [],
        certifiedRegisterIds: none,
        markedToday: 0,
        lastMarkedDate: null,
        today: '2026-12-04',
      }),
    ).toEqual([])
  })

  it('leaves out students whose fees are hidden from this role', () => {
    const hidden = { ...student(1001, 0, 0), status: 'Fully Paid' as const }
    expect(
      buildAttentionItems({
        students: [hidden],
        certifiedRegisterIds: none,
        markedToday: 1,
        lastMarkedDate: null,
        today: '2026-12-04',
      }),
    ).toEqual([])
  })

  it('matches certificates by register number, since the student list has no row ids', () => {
    const withoutId = { ...student(1001, 10000, 10000), id: undefined }
    expect(
      buildAttentionItems({
        students: [withoutId, student(1002, 10000, 10000)],
        certifiedRegisterIds: new Set([1001]),
        markedToday: 1,
        lastMarkedDate: null,
        today: '2026-12-04',
      }),
    ).toMatchObject([{ kind: 'certificates', count: 1, students: [{ registerId: 1002 }] }])
  })

  it('reports who has not posted a daily update and how many are waiting to be read', () => {
    const base = { students: [], certifiedRegisterIds: none, markedToday: 0, lastMarkedDate: null, today: '2026-12-07' }
    expect(
      buildAttentionItems({ ...base, dailyUpdates: { date: '2026-12-05', missing: ['Asha'], unseen: 2 } }),
    ).toEqual([{ kind: 'updates', date: '2026-12-05', missing: ['Asha'], unseen: 2 }])
    expect(buildAttentionItems({ ...base, dailyUpdates: { date: '2026-12-05', missing: [], unseen: 0 } })).toEqual([])
    expect(buildAttentionItems({ ...base, dailyUpdates: null })).toEqual([])
  })
})
