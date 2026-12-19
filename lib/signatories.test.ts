import { describe, expect, it } from 'vitest'
import { signatureOf, type Signatory } from '@/lib/signatories'

const SIGNATORIES: Signatory[] = [
  { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
  { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin' },
  { name: 'Asha K', document: 'certificate', image: 'data:image/png;base64,asha-certificate' },
  { name: 'Asha K', document: 'invoice', image: 'data:image/png;base64,asha-invoice' },
]

describe('signatureOf', () => {
  it('finds a person whichever document their signature was filed for', () => {
    expect(signatureOf(SIGNATORIES, 'Selva Prakash')).toBe('data:image/png;base64,selva')
    expect(signatureOf(SIGNATORIES, 'Pravin Kumar')).toBe('data:image/png;base64,pravin')
  })

  it('prefers the invoice signature when a person has both', () => {
    expect(signatureOf(SIGNATORIES, 'Asha K')).toBe('data:image/png;base64,asha-invoice')
    expect(signatureOf([...SIGNATORIES].reverse(), 'Asha K')).toBe('data:image/png;base64,asha-invoice')
  })

  it('ignores case and spacing, but needs the whole name', () => {
    expect(signatureOf(SIGNATORIES, '  pravin   KUMAR ')).toBe('data:image/png;base64,pravin')
    expect(signatureOf(SIGNATORIES, 'Pravin')).toBeUndefined()
    expect(signatureOf(SIGNATORIES, 'Pravin Kumar M')).toBeUndefined()
  })

  it('has nothing for nobody', () => {
    expect(signatureOf(SIGNATORIES, undefined)).toBeUndefined()
    expect(signatureOf(SIGNATORIES, null)).toBeUndefined()
    expect(signatureOf(SIGNATORIES, '   ')).toBeUndefined()
    expect(signatureOf([], 'Selva Prakash')).toBeUndefined()
  })
})
