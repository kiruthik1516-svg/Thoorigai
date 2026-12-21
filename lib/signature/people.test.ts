import { describe, expect, it } from 'vitest'
import { signaturePeople } from './people'
import type { ReviewedSignature } from './api'
import type { SignatoryPerson } from '@/lib/signatories'

const own = (over: Partial<ReviewedSignature> = {}): ReviewedSignature => ({
  image: 'data:image/png;base64,OWN',
  width: 300,
  height: 100,
  status: 'approved',
  forInvoice: false,
  forCertificate: false,
  forLogSheet: true,
  updatedAt: '2026-12-21T10:00:00Z',
  profileId: 'p1',
  name: 'Kiruthik Kumar M',
  role: 'admin',
  olderDocuments: [],
  ...over,
})

const kept = (over: Partial<SignatoryPerson> = {}): SignatoryPerson => ({
  name: 'Selva Prakash',
  image: 'data:image/png;base64,KEPT',
  forInvoice: true,
  forCertificate: false,
  hasAccount: false,
  replacedOn: [],
  ...over,
})

describe('signaturePeople', () => {
  it('gives each person one entry, with both signatures when they have both', () => {
    const people = signaturePeople([own()], [kept({ name: 'kiruthik  kumar m', hasAccount: true })])
    expect(people).toHaveLength(1)
    expect(people[0]).toMatchObject({ key: 'p1', name: 'Kiruthik Kumar M', hasAccount: true, sharedWith: 0 })
    expect(people[0].own?.profileId).toBe('p1')
    expect(people[0].named?.name).toBe('kiruthik  kumar m')
  })

  it('keeps people with only one kind of signature as their own entries', () => {
    const people = signaturePeople(
      [own({ profileId: 'p2', name: 'Anita Roy', role: 'staff' })],
      [kept(), kept({ name: 'Kokila M', hasAccount: true })],
    )
    expect(people.map((p) => [p.name, p.own !== null, p.named !== null, p.hasAccount])).toEqual([
      ['Anita Roy', true, false, true],
      ['Kokila M', false, true, true],
      ['Selva Prakash', false, true, false],
    ])
    expect(people.find((p) => p.name === 'Selva Prakash')!.key).toBe('name:selva prakash')
  })

  it('puts the signatures waiting for approval first, then goes by name', () => {
    const people = signaturePeople(
      [
        own({ profileId: 'a', name: 'Zara Ali', status: 'pending' }),
        own({ profileId: 'b', name: 'Anita Roy' }),
        own({ profileId: 'c', name: 'Mohan Das', status: 'pending' }),
      ],
      [kept({ name: 'Bala' })],
    )
    expect(people.map((p) => p.name)).toEqual(['Mohan Das', 'Zara Ali', 'Anita Roy', 'Bala'])
  })

  it('does not guess whose it is when two accounts share the name kept by name', () => {
    const people = signaturePeople(
      [own({ profileId: 'a', name: 'Pravin Kumar' }), own({ profileId: 'b', name: 'Pravin  Kumar' })],
      [kept({ name: 'Pravin Kumar', hasAccount: true })],
    )
    expect(people).toHaveLength(3)
    expect(people.filter((p) => p.own).every((p) => p.named === null)).toBe(true)
    expect(people.find((p) => p.own === null)).toMatchObject({ name: 'Pravin Kumar', hasAccount: true, sharedWith: 2 })
  })

  it('is empty when nobody has a signature', () => {
    expect(signaturePeople([], [])).toEqual([])
  })
})
