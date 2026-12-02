/**
 * Permanently removing a user happens in two steps (see app/api/admin/users/remove):
 *   1. the database clears the profile and sets profiles.removed_at;
 *   2. the Auth user is renamed to removedEmailFor(id), which releases the real sign-in email.
 * If step 2 fails, the profile already counts as removed, so the Users page must still offer a retry.
 */
export const REMOVED_EMAIL_DOMAIN = '@removed.invalid'

export function removedEmailFor(userId: string): string {
  return `removed-${userId}${REMOVED_EMAIL_DOMAIN}`
}

export function isReleasedEmail(email: string | null | undefined): boolean {
  return typeof email === 'string' && email.endsWith(REMOVED_EMAIL_DOMAIN)
}

/** Shown on the Users page: the profile is cleared, but the sign-in email is still held. */
export type IncompleteRemoval = { id: string; removedAt: string }

/** The remove endpoint marks a failure of step 2 with this, so the page can list it for retry. */
export const RELEASE_EMAIL_STAGE = 'release-email'

/**
 * Removed profiles whose Auth email has not been released. A lookup that fails counts as not
 * released: that is exactly how a stuck removal looks (for example Auth returning 500 for the user).
 */
export async function findIncompleteRemovals(
  removed: readonly { id: string; removed_at: string | null }[],
  emailOf: (userId: string) => Promise<string | null | undefined>,
): Promise<IncompleteRemoval[]> {
  const checked = await Promise.all(
    removed.map(async (profile) => {
      let email: string | null | undefined
      try {
        email = await emailOf(profile.id)
      } catch {
        email = null
      }
      return isReleasedEmail(email) ? null : { id: profile.id, removedAt: profile.removed_at ?? '' }
    }),
  )
  return checked.filter((entry): entry is IncompleteRemoval => entry !== null)
}
