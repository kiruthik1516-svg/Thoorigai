export type SignedDocument = 'invoice' | 'certificate'

export type Signatory = {
  name: string
  document: SignedDocument
  /** A PNG data URL. */
  image: string
}

const sameName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * A person's signature whichever document it was filed for: the invoice one first, then the certificate one. For a
 * document with no signatory list of its own (the attendance log sheet). Matched by exact name, as signatureFor is.
 */
export function signatureOf(signatories: readonly Signatory[], name: string | null | undefined): string | undefined {
  if (!name?.trim()) return undefined
  const theirs = signatories.filter((s) => sameName(s.name) === sameName(name))
  return (theirs.find((s) => s.document === 'invoice') ?? theirs[0])?.image
}

/** The signature of the person printed under this name, if they are one of the signatories. */
export function signatureFor(signatories: readonly Signatory[], name: string | null | undefined): string | undefined {
  if (!name?.trim()) return undefined
  return signatories.find((s) => sameName(s.name) === sameName(name))?.image
}
