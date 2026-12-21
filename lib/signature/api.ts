import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/http/errors'

/** What a signature row looks like to the client. `image` is a PNG data URL. */
export interface OwnSignature {
  image: string
  width: number
  height: number
  status: 'pending' | 'approved'
  forInvoice: boolean
  forCertificate: boolean
  forLogSheet: boolean
  updatedAt: string
}

/** A signature as an admin reviews it: whose it is, and the documents the older, name-matched file has them on. */
export interface ReviewedSignature extends OwnSignature {
  profileId: string
  name: string
  role: string
  olderDocuments: string[]
}

export const OWN_SIGNATURE_COLUMNS =
  'image, width, height, status, for_invoice, for_certificate, for_log_sheet, updated_at' as const

export function toOwnSignature(row: {
  image: string
  width: number
  height: number
  status: string
  for_invoice: boolean
  for_certificate: boolean
  for_log_sheet: boolean
  updated_at: string
}): OwnSignature {
  return {
    image: row.image,
    width: row.width,
    height: row.height,
    status: row.status === 'approved' ? 'approved' : 'pending',
    forInvoice: row.for_invoice,
    forCertificate: row.for_certificate,
    forLogSheet: row.for_log_sheet,
    updatedAt: row.updated_at,
  }
}

/** The error a signature function raised, as the API error to answer with; null when it is something unexpected. */
export function signatureDbError(error: { code?: string; message: string }) {
  if (error.code === 'P0002') return new NotFoundError('That signature was not found.')
  if (error.code === '22023') return new ValidationError(error.message)
  if (error.code === '42501') return new ForbiddenError('You cannot change this signature.')
  return null
}
