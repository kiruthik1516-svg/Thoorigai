import { describe, expect, it } from 'vitest'
import { WARNING_TEXT, documentsLabel } from './signature-text'

describe('documentsLabel', () => {
  it('lists the documents in plain words', () => {
    expect(documentsLabel({ forInvoice: true, forCertificate: true, forLogSheet: true })).toBe(
      'invoices, certificates and attendance log sheets',
    )
    expect(documentsLabel({ forInvoice: false, forCertificate: true, forLogSheet: true })).toBe(
      'certificates and attendance log sheets',
    )
    expect(documentsLabel({ forInvoice: false, forCertificate: false, forLogSheet: true })).toBe(
      'attendance log sheets',
    )
  })

  it('says so when it is on none', () => {
    expect(documentsLabel({ forInvoice: false, forCertificate: false, forLogSheet: false })).toBe('no documents')
  })
})

describe('WARNING_TEXT', () => {
  it('has a sentence for every warning the processing can give', () => {
    expect(Object.keys(WARNING_TEXT).sort()).toEqual(['busy', 'cut-off', 'faint', 'no-ink', 'small'])
    expect(Object.values(WARNING_TEXT).every((text) => text.length > 20)).toBe(true)
  })
})
