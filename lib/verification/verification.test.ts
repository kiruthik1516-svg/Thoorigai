import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/env', () => ({
  clientEnv: { NEXT_PUBLIC_APP_URL: 'https://app.test', NEXT_PUBLIC_VERIFY_BASE_URL: 'https://verify.test/' },
}))
import { codeFromInput, codeFromScan, parseVerificationCode } from './code'
import {
  credentialFromRow,
  formatCredentialDate,
  formatRupees,
  linkedInAddToProfileUrl,
  linkedInShareUrl,
} from './credential'

const certRow = {
  status: 'Valid',
  document_type: 'certificate',
  student_name: 'Asha Kumar',
  course_name: 'Full Stack Development',
  issue_date: '2026-11-30',
  invoice_number: null,
  credential_id: 'TAI-2026-0042',
  start_date: '2026-08-01',
  end_date: '2026-11-15',
  skills: ['React', '', 'SQL'],
  amount_paise: null,
  issuer_name: 'ThoorigAI Infotech',
}

describe('verification codes', () => {
  it('accepts codes, quoted or double-encoded, and rejects anything else', () => {
    expect(parseVerificationCode('Xk3_9pQa2B')).toBe('Xk3_9pQa2B')
    expect(parseVerificationCode(' "Xk3_9pQa2B" ')).toBe('Xk3_9pQa2B')
    expect(parseVerificationCode('%58k3_9pQa2B')).toBe('Xk3_9pQa2B')
    expect(parseVerificationCode('abc')).toBeNull()
    expect(parseVerificationCode('Xk3 9pQa2B')).toBeNull()
    expect(parseVerificationCode('%')).toBeNull()
  })

  it('takes the code out of a pasted verify link', () => {
    expect(codeFromInput('https://example.com/verify/Xk3_9pQa2B?utm=x')).toBe('Xk3_9pQa2B')
    expect(codeFromInput('example.com/verify/Xk3_9pQa2B/')).toBe('Xk3_9pQa2B')
    expect(codeFromInput('  Xk3_9pQa2B ')).toBe('Xk3_9pQa2B')
    expect(codeFromInput('https://example.com/other/Xk3_9pQa2B')).toBeNull()
  })

  it('accepts a scanned QR code only when it holds a verify link', () => {
    expect(codeFromScan('https://thoorigai-infotech.vercel.app/verify/Xk3_9pQa2B')).toBe('Xk3_9pQa2B')
    expect(codeFromScan(' https://example.com/verify/Xk3_9pQa2B?src=qr ')).toBe('Xk3_9pQa2B')
    // A bare code is fine to type, but a QR code that is only text is not one of ours.
    expect(codeFromScan('Xk3_9pQa2B')).toBeNull()
    expect(codeFromScan('upi://pay?pa=someone@bank&am=100')).toBeNull()
    expect(codeFromScan('https://example.com/verify/bad code!')).toBeNull()
  })
})

describe('credentialFromRow', () => {
  it('maps a certificate row and drops blank skills', () => {
    expect(credentialFromRow('code123', certRow)).toMatchObject({
      status: 'valid',
      kind: 'certificate',
      holderName: 'Asha Kumar',
      credentialId: 'TAI-2026-0042',
      skills: ['React', 'SQL'],
      amountPaise: null,
      directorName: null,
      trainerName: null,
    })
  })

  it('reads the signatories of a certificate, and ignores them on an invoice', () => {
    const signed = { ...certRow, director_name: ' Dr. Rao ', trainer_name: '' }
    expect(credentialFromRow('code123', signed)).toMatchObject({ directorName: 'Dr. Rao', trainerName: null })
    expect(credentialFromRow('code123', { ...signed, document_type: 'invoice' })).toMatchObject({
      directorName: null,
      trainerName: null,
    })
  })

  it('maps an invoice row, using the invoice number as its id', () => {
    const credential = credentialFromRow('code123', {
      ...certRow,
      document_type: 'invoice',
      invoice_number: 'TAI/2026/0007',
      credential_id: null,
      amount_paise: '1180000',
      skills: null,
    })
    expect(credential).toMatchObject({ kind: 'invoice', credentialId: 'TAI/2026/0007', amountPaise: 1180000 })
  })

  it('works with rows from the older function', () => {
    const credential = credentialFromRow('code123', {
      status: 'Valid',
      document_type: 'certificate',
      student_name: 'A…',
      course_name: 'Python',
      issue_date: '2026-11-30',
      invoice_number: null,
    })
    expect(credential).toMatchObject({
      status: 'valid',
      skills: [],
      credentialId: null,
      startDate: null,
      directorName: null,
    })
  })

  it('treats Invalid, missing dates and unknown types as invalid', () => {
    expect(credentialFromRow('c', { status: 'Invalid' })).toEqual({ status: 'invalid' })
    expect(credentialFromRow('c', undefined)).toEqual({ status: 'invalid' })
    expect(credentialFromRow('c', { ...certRow, issue_date: null })).toEqual({ status: 'invalid' })
    expect(credentialFromRow('c', { ...certRow, document_type: 'other' })).toEqual({ status: 'invalid' })
  })
})

describe('formatting and links', () => {
  it('formats calendar dates without a timezone shift, and rupees from paise', () => {
    expect(formatCredentialDate('2026-01-01')).toBe('1 Jan 2026')
    expect(formatRupees(1180000)).toBe('₹11,800.00')
  })

  it('prefills LinkedIn add-to-profile with name, issuer, month and id', () => {
    const credential = credentialFromRow('code123', certRow)
    if (credential.status !== 'valid') throw new Error('expected valid')
    const url = new URL(linkedInAddToProfileUrl(credential))
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/profile/add')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      startTask: 'CERTIFICATION_NAME',
      name: 'Full Stack Development',
      organizationName: 'ThoorigAI Infotech',
      issueYear: '2026',
      issueMonth: '11',
      certId: 'TAI-2026-0042',
    })
    expect(url.searchParams.get('certUrl')).toBe('https://verify.test/verify/code123')
    expect(linkedInShareUrl('code123')).toMatch(/share-offsite\/\?url=.*%2Fverify%2Fcode123$/)
  })
})
