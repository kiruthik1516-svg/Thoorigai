import { brand } from '@/lib/brand'

/** One public verification answer, as the credential page and its share image use it. */
export type Credential =
  | {
      status: 'valid'
      kind: 'certificate' | 'invoice'
      code: string
      holderName: string
      courseName: string | null
      /** ISO date (yyyy-mm-dd). */
      issueDate: string
      credentialId: string | null
      invoiceNumber: string | null
      startDate: string | null
      endDate: string | null
      skills: string[]
      amountPaise: number | null
      issuerName: string
      /** Signatories printed on a certificate; null when not recorded or for invoices. */
      directorName: string | null
      trainerName: string | null
    }
  | { status: 'invalid' }
  | { status: 'unavailable' }

type Row = {
  status?: string | null
  document_type?: string | null
  student_name?: string | null
  course_name?: string | null
  issue_date?: string | null
  invoice_number?: string | null
  credential_id?: string | null
  start_date?: string | null
  end_date?: string | null
  skills?: string[] | null
  amount_paise?: number | string | null
  issuer_name?: string | null
  director_name?: string | null
  trainer_name?: string | null
}

const isoDate = (value: string | null | undefined) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null

/** Turns a `public_verify_document` row into a Credential. Rows from the older function (fewer columns) work too. */
export function credentialFromRow(code: string, row: Row | null | undefined): Credential {
  if (!row || row.status !== 'Valid') return { status: 'invalid' }
  const issueDate = isoDate(row.issue_date)
  const kind = row.document_type === 'invoice' ? 'invoice' : row.document_type === 'certificate' ? 'certificate' : null
  if (!issueDate || !kind) return { status: 'invalid' }
  const amount = row.amount_paise === null || row.amount_paise === undefined ? null : Number(row.amount_paise)

  return {
    status: 'valid',
    kind,
    code,
    holderName: row.student_name?.trim() || 'Name not recorded',
    courseName: row.course_name?.trim() || null,
    issueDate,
    credentialId: row.credential_id?.trim() || (kind === 'invoice' ? row.invoice_number?.trim() || null : null),
    invoiceNumber: row.invoice_number?.trim() || null,
    startDate: isoDate(row.start_date),
    endDate: isoDate(row.end_date),
    skills: Array.isArray(row.skills) ? row.skills.filter((skill) => typeof skill === 'string' && skill.trim()) : [],
    amountPaise: amount !== null && Number.isFinite(amount) ? amount : null,
    issuerName: row.issuer_name?.trim() || brand.displayName,
    directorName: kind === 'certificate' ? row.director_name?.trim() || null : null,
    trainerName: kind === 'certificate' ? row.trainer_name?.trim() || null : null,
  }
}

/** The page's own address, as people share it. */
export function credentialUrl(code: string): string {
  return `${brand.verifyBaseUrl}/verify/${encodeURIComponent(code)}`
}

/** "30 Nov 2026". Dates are calendar dates, so format them in UTC to avoid a timezone shift. */
export function formatCredentialDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatRupees(paise: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)
}

/** LinkedIn "Add licence or certification" link, prefilled. */
export function linkedInAddToProfileUrl(credential: Extract<Credential, { status: 'valid' }>): string {
  const [year, month] = credential.issueDate.split('-')
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: credential.courseName ?? 'Certificate',
    organizationName: credential.issuerName,
    issueYear: year ?? '',
    issueMonth: String(Number(month ?? '1')),
    certUrl: credentialUrl(credential.code),
  })
  if (credential.credentialId) params.set('certId', credential.credentialId)
  return `https://www.linkedin.com/profile/add?${params.toString()}`
}

export function linkedInShareUrl(code: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(credentialUrl(code))}`
}
