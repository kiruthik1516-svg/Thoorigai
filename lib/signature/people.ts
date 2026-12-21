import { normalizeName, type SignatoryPerson } from '@/lib/signatories'
import type { ReviewedSignature } from '@/lib/signature/api'

/**
 * One person on the Signatures page. A team member who saved their own signature is an `own` entry; the older
 * signature kept for them by name (if any) hangs off the same entry. People who have not saved one themselves, and
 * people who do not sign in, are `named` only.
 */
export type SignaturePerson = {
  /** The profile id when they saved their own signature, else "name:" and the normalised name. */
  key: string
  name: string
  own: ReviewedSignature | null
  named: SignatoryPerson | null
  /** A team member with this name can sign in. */
  hasAccount: boolean
  /** How many team members with a saved signature share this name, when that makes it unclear whose `named` is. */
  sharedWith: number
}

/**
 * Joins the signatures team members saved with the ones kept by name, one entry for each person, waiting ones first.
 * The two are matched by name, as the printed documents match them. A name kept by name goes with the team member's
 * own signature only when exactly one team member with a saved signature has that name; with two (the same name on
 * two accounts) it is not clear whose it is, so it stays as its own entry.
 */
export function signaturePeople(
  reviewed: readonly ReviewedSignature[],
  named: readonly SignatoryPerson[],
): SignaturePerson[] {
  const owners = new Map<string, ReviewedSignature[]>()
  for (const signature of reviewed) {
    const key = normalizeName(signature.name)
    owners.set(key, [...(owners.get(key) ?? []), signature])
  }

  const keptFor = new Map<string, SignatoryPerson>()
  const alone: { person: SignatoryPerson; sharedWith: number }[] = []
  for (const person of named) {
    const sameName = owners.get(normalizeName(person.name))
    if (sameName?.length === 1) keptFor.set(sameName[0].profileId, person)
    else alone.push({ person, sharedWith: sameName?.length ?? 0 })
  }

  const people: SignaturePerson[] = [
    ...reviewed.map((own) => ({
      key: own.profileId,
      name: own.name,
      own,
      named: keptFor.get(own.profileId) ?? null,
      hasAccount: true,
      sharedWith: 0,
    })),
    ...alone.map(({ person, sharedWith }) => ({
      key: `name:${normalizeName(person.name)}`,
      name: person.name,
      own: null,
      named: person,
      hasAccount: person.hasAccount,
      sharedWith,
    })),
  ]

  const waiting = (person: SignaturePerson) => Number(person.own?.status === 'pending')
  return people.sort((a, b) => waiting(b) - waiting(a) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key))
}
