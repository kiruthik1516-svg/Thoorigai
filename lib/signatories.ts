export type SignedDocument = 'invoice' | 'certificate'

export type Signatory = {
  name: string
  document: SignedDocument
  /** A PNG data URL. */
  image: string
}

const sameName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/** The signature of the person printed under this name, if they are one of the signatories. */
export function signatureFor(signatories: readonly Signatory[], name: string | null | undefined): string | undefined {
  if (!name?.trim()) return undefined
  return signatories.find((s) => sameName(s.name) === sameName(name))?.image
}
