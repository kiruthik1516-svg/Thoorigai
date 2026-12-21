/** The documents a signature can be used on. The attendance log sheet has no signatory list of its own to pick from. */
export type SignedDocument = 'invoice' | 'certificate' | 'log-sheet'

export type Signatory = {
  name: string
  document: SignedDocument
  /** A PNG data URL. */
  image: string
  /** Set when the signature is a team member's own (User settings > Signature); older ones are known by name only. */
  profileId?: string
}

/** A team member's approved signature, and the documents an admin let it appear on. */
export type AccountSignature = {
  profileId: string
  name: string
  image: string
  forInvoice: boolean
  forCertificate: boolean
  forLogSheet: boolean
}

export const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Everything printable, as one list: the signatures loaded for people without an account (signatories) and the
 * team members' own approved ones, one entry for each document an admin switched on. A member's signature takes the
 * place of an older one of the same name for the same document, so the pickers show one person once and in the same
 * position. An older signature for a document the member's is not switched on for stays in use.
 */
export function mergeSignatories(older: readonly Signatory[], accounts: readonly AccountSignature[]): Signatory[] {
  const own: Signatory[] = accounts.flatMap((a) => {
    const entry = (document: SignedDocument): Signatory => ({
      name: a.name,
      document,
      image: a.image,
      profileId: a.profileId,
    })
    return [
      ...(a.forInvoice ? [entry('invoice')] : []),
      ...(a.forCertificate ? [entry('certificate')] : []),
      ...(a.forLogSheet ? [entry('log-sheet')] : []),
    ]
  })

  const used = new Set<Signatory>()
  const merged: Signatory[] = []
  for (const s of older) {
    const replacement = own.find(
      (o) => !used.has(o) && o.document === s.document && normalizeName(o.name) === normalizeName(s.name),
    )
    const taken = own.some((o) => o.document === s.document && normalizeName(o.name) === normalizeName(s.name))
    if (replacement) {
      used.add(replacement)
      merged.push(replacement)
    } else if (!taken) {
      merged.push(s)
    }
  }
  return [...merged, ...own.filter((o) => !used.has(o))]
}

/**
 * The signature printed on the attendance log sheet for this team member: the one they saved themselves and an admin
 * allowed on log sheets, else (people who have not saved one) the older signature on file under their name: the
 * invoice one first, then the certificate one. Older ones are matched by exact name, as signatureFor is.
 */
export function logSheetSignature(
  signatories: readonly Signatory[],
  person: { id?: string | null; name?: string | null } | null | undefined,
): string | undefined {
  if (!person) return undefined
  if (person.id) {
    const own = signatories.find((s) => s.profileId === person.id && s.document === 'log-sheet')
    if (own) return own.image
  }
  if (!person.name?.trim()) return undefined
  const theirs = signatories.filter(
    (s) => !s.profileId && s.document !== 'log-sheet' && normalizeName(s.name) === normalizeName(person.name!),
  )
  return (theirs.find((s) => s.document === 'invoice') ?? theirs[0])?.image
}

/** The signature of the person printed under this name, if they are one of the signatories. */
export function signatureFor(signatories: readonly Signatory[], name: string | null | undefined): string | undefined {
  if (!name?.trim()) return undefined
  return signatories.find((s) => normalizeName(s.name) === normalizeName(name))?.image
}

/**
 * A person whose signature is kept by name (Settings > Signatures, in the person's row): somebody who does not sign
 * in, or an older signature that was loaded for a team member. One entry for each person, with the documents they
 * sign (an older signature holds one row for each document).
 */
export type SignatoryPerson = {
  name: string
  /** A PNG data URL: the picture of the person's first row. */
  image: string
  forInvoice: boolean
  forCertificate: boolean
  /** A team member with this name can sign in (their account is not disabled or removed). */
  hasAccount: boolean
  /** The documents on which this person's own approved signature is used instead of this one. */
  replacedOn: ('invoice' | 'certificate')[]
}

/**
 * The older, name-kept signatures grouped by person, in name order. `older` is in the order the pickers show them
 * (the first picture found for a person is the one shown), `accounts` are the team members' approved signatures, and
 * `accountNames` the names of the active team members.
 */
export function signatoryPeople(
  older: readonly Signatory[],
  accounts: readonly AccountSignature[],
  accountNames: readonly string[],
): SignatoryPerson[] {
  const people = new Map<string, SignatoryPerson>()
  for (const row of older) {
    if (row.document !== 'invoice' && row.document !== 'certificate') continue
    const key = normalizeName(row.name)
    const person = people.get(key) ?? {
      name: row.name.trim().replace(/\s+/g, ' '),
      image: row.image,
      forInvoice: false,
      forCertificate: false,
      hasAccount: false,
      replacedOn: [],
    }
    if (row.document === 'invoice') person.forInvoice = true
    else person.forCertificate = true
    people.set(key, person)
  }

  const named = new Set(accountNames.map(normalizeName))
  for (const [key, person] of people) {
    person.hasAccount = named.has(key)
    const own = accounts.filter((a) => normalizeName(a.name) === key)
    if (person.forInvoice && own.some((a) => a.forInvoice)) person.replacedOn.push('invoice')
    if (person.forCertificate && own.some((a) => a.forCertificate)) person.replacedOn.push('certificate')
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
}
