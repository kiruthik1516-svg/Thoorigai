import { describe, expect, it } from 'vitest'
import {
  logSheetSignature,
  mergeSignatories,
  signatoryPeople,
  type AccountSignature,
  type Signatory,
} from '@/lib/signatories'

const SIGNATORIES: Signatory[] = [
  { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
  { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin' },
  { name: 'Asha K', document: 'certificate', image: 'data:image/png;base64,asha-certificate' },
  { name: 'Asha K', document: 'invoice', image: 'data:image/png;base64,asha-invoice' },
]

const person = (name: string | null | undefined, id?: string) => ({ id, name })

describe('logSheetSignature', () => {
  it('finds a person whichever document their older signature was filed for', () => {
    expect(logSheetSignature(SIGNATORIES, person('Selva Prakash'))).toBe('data:image/png;base64,selva')
    expect(logSheetSignature(SIGNATORIES, person('Pravin Kumar'))).toBe('data:image/png;base64,pravin')
  })

  it('prefers the older invoice signature when a person has both', () => {
    expect(logSheetSignature(SIGNATORIES, person('Asha K'))).toBe('data:image/png;base64,asha-invoice')
    expect(logSheetSignature([...SIGNATORIES].reverse(), person('Asha K'))).toBe('data:image/png;base64,asha-invoice')
  })

  it('ignores case and spacing, but needs the whole name', () => {
    expect(logSheetSignature(SIGNATORIES, person('  pravin   KUMAR '))).toBe('data:image/png;base64,pravin')
    expect(logSheetSignature(SIGNATORIES, person('Pravin'))).toBeUndefined()
    expect(logSheetSignature(SIGNATORIES, person('Pravin Kumar M'))).toBeUndefined()
  })

  it('has nothing for nobody', () => {
    expect(logSheetSignature(SIGNATORIES, undefined)).toBeUndefined()
    expect(logSheetSignature(SIGNATORIES, person(undefined))).toBeUndefined()
    expect(logSheetSignature(SIGNATORIES, person(null))).toBeUndefined()
    expect(logSheetSignature(SIGNATORIES, person('   '))).toBeUndefined()
    expect(logSheetSignature([], person('Selva Prakash'))).toBeUndefined()
  })

  it('uses the signature a person saved themselves when it is allowed on log sheets, before any older one', () => {
    const list: Signatory[] = [
      ...SIGNATORIES,
      { name: 'Pravin Kumar', document: 'log-sheet', image: 'data:image/png;base64,pravin-own', profileId: 'p1' },
    ]
    expect(logSheetSignature(list, person('Pravin Kumar', 'p1'))).toBe('data:image/png;base64,pravin-own')
  })

  it('finds the saved signature by account, not by name', () => {
    const list: Signatory[] = [
      { name: 'Pravin Kumar', document: 'log-sheet', image: 'data:image/png;base64,mod', profileId: 'moderator' },
      { name: 'Pravin Kumar', document: 'log-sheet', image: 'data:image/png;base64,staff', profileId: 'staff' },
    ]
    expect(logSheetSignature(list, person('Pravin Kumar', 'staff'))).toBe('data:image/png;base64,staff')
    expect(logSheetSignature(list, person('Pravin Kumar', 'moderator'))).toBe('data:image/png;base64,mod')
    // Someone with the same name and no saved signature does not borrow another account's.
    expect(logSheetSignature(list, person('Pravin Kumar', 'third'))).toBeUndefined()
  })

  it('does not use a saved signature that is not allowed on log sheets, and falls back to the older one', () => {
    const list: Signatory[] = [
      ...SIGNATORIES,
      { name: 'Pravin Kumar', document: 'invoice', image: 'data:image/png;base64,pravin-own', profileId: 'p1' },
    ]
    expect(logSheetSignature(list, person('Pravin Kumar', 'p1'))).toBe('data:image/png;base64,pravin')
  })
})

describe('mergeSignatories', () => {
  const account = (over: Partial<AccountSignature> = {}): AccountSignature => ({
    profileId: 'p1',
    name: 'Pravin Kumar',
    image: 'data:image/png;base64,own',
    forInvoice: false,
    forCertificate: false,
    forLogSheet: true,
    ...over,
  })

  it('keeps the older signatures as they are when nobody has saved their own', () => {
    expect(mergeSignatories(SIGNATORIES, [])).toEqual(SIGNATORIES)
  })

  it('adds one entry for each document an account signature is allowed on', () => {
    const merged = mergeSignatories([], [account({ forInvoice: true, forCertificate: true })])
    expect(merged.map((s) => s.document)).toEqual(['invoice', 'certificate', 'log-sheet'])
    expect(merged.every((s) => s.profileId === 'p1' && s.name === 'Pravin Kumar')).toBe(true)
    expect(mergeSignatories([], [account({ forLogSheet: false })])).toEqual([])
  })

  it('puts the saved signature where the older one of the same name and document was', () => {
    const merged = mergeSignatories(SIGNATORIES, [
      account({ name: ' selva  PRAKASH ', profileId: 'p2', forInvoice: true, forLogSheet: false }),
    ])
    expect(merged.map((s) => [s.name, s.document, s.image])).toEqual([
      [' selva  PRAKASH ', 'invoice', 'data:image/png;base64,own'],
      ['Pravin Kumar', 'certificate', 'data:image/png;base64,pravin'],
      ['Asha K', 'certificate', 'data:image/png;base64,asha-certificate'],
      ['Asha K', 'invoice', 'data:image/png;base64,asha-invoice'],
    ])
  })

  it('leaves an older signature in use for a document the saved one is not switched on for', () => {
    const merged = mergeSignatories(SIGNATORIES, [account({ forInvoice: false, forCertificate: false })])
    expect(merged.filter((s) => s.name === 'Pravin Kumar').map((s) => [s.document, s.profileId])).toEqual([
      ['certificate', undefined],
      ['log-sheet', 'p1'],
    ])
  })

  it('never lists the same person twice for one document', () => {
    const merged = mergeSignatories(
      [
        { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,a' },
        { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,b' },
      ],
      [account({ forCertificate: true, forLogSheet: false })],
    )
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ document: 'certificate', profileId: 'p1' })
  })
})

describe('signatoryPeople', () => {
  const row = (name: string, document: Signatory['document'], image = `img-${name}-${document}`): Signatory => ({
    name,
    document,
    image,
  })
  const account = (name: string, over: Partial<AccountSignature> = {}): AccountSignature => ({
    profileId: `id-${name}`,
    name,
    image: 'own',
    forInvoice: false,
    forCertificate: false,
    forLogSheet: true,
    ...over,
  })

  it('is one person for each name, with the documents they sign, in name order', () => {
    const people = signatoryPeople(
      [
        row('Selva Prakash', 'invoice'),
        row('Christy Jenisha', 'certificate'),
        row('  selva   PRAKASH ', 'certificate', 'other'),
      ],
      [],
      [],
    )
    expect(people.map((p) => p.name)).toEqual(['Christy Jenisha', 'Selva Prakash'])
    expect(people[1]).toMatchObject({ forInvoice: true, forCertificate: true, image: 'img-Selva Prakash-invoice' })
    expect(people[0]).toMatchObject({ forInvoice: false, forCertificate: true })
  })

  it('ignores a log-sheet entry, which older signatures never have', () => {
    expect(signatoryPeople([row('Only Log', 'log-sheet')], [], [])).toEqual([])
  })

  it('says who has an account, and where their own signature replaces this one', () => {
    const people = signatoryPeople(
      [row('Kokila M', 'invoice'), row('Kokila M', 'certificate'), row('Selva Prakash', 'invoice')],
      [
        account('kokila  m', { forInvoice: true }),
        account('Somebody Else', { forInvoice: true, forCertificate: true }),
      ],
      ['Kokila M', 'Somebody Else'],
    )
    const kokila = people.find((p) => p.name === 'Kokila M')!
    expect(kokila.hasAccount).toBe(true)
    // Their own signature is on invoices, not certificates: the older certificate one is still the one in use.
    expect(kokila.replacedOn).toEqual(['invoice'])
    const selva = people.find((p) => p.name === 'Selva Prakash')!
    expect(selva).toMatchObject({ hasAccount: false, replacedOn: [] })
  })

  it('does not count a document the person does not sign as replaced', () => {
    const [only] = signatoryPeople(
      [row('Pat', 'invoice')],
      [account('Pat', { forInvoice: true, forCertificate: true })],
      ['Pat'],
    )
    expect(only.replacedOn).toEqual(['invoice'])
  })
})
