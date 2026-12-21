import type { SignatureWarning } from '@/lib/signature/process'

/** What to tell a person about the picture they chose, in the words of someone helping them take a better one. */
export const WARNING_TEXT: Record<SignatureWarning, string> = {
  'no-ink':
    'No signature was found in this picture. Sign with a dark pen on plain white paper, or raise the sensitivity.',
  faint: 'The ink looks faint. Raise the sensitivity, or sign again with a darker pen.',
  'cut-off':
    'The signature runs into the edge of the frame. Widen the frame to leave some empty paper all around it, or take the photo again.',
  small: 'The signature is small in the picture, so it may look soft when printed. Take the photo closer to it.',
  busy: 'There are a lot of other marks. Use plain white paper with no lines, and lower the sensitivity.',
}

type Where = { forInvoice: boolean; forCertificate: boolean; forLogSheet: boolean }

/** "invoices, certificates and attendance log sheets", or "no documents" when every switch is off. */
export function documentsLabel(where: Where): string {
  const names = [
    where.forInvoice && 'invoices',
    where.forCertificate && 'certificates',
    where.forLogSheet && 'attendance log sheets',
  ].filter((name): name is string => name !== false)
  if (names.length === 0) return 'no documents'
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
