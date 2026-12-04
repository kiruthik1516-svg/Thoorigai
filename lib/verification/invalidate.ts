import 'server-only'
import { revalidateTag } from 'next/cache'
import { CREDENTIALS_CACHE_TAG } from './cache-tag'

/**
 * Drops every cached public credential lookup, so the next visit reads the database again. Call it from a route
 * handler after anything that can stop a credential verifying: revoking a certificate, cancelling a payment,
 * deleting a student. `expire: 0` means no visitor is shown the old answer, not even once.
 */
export function forgetCachedCredentials(): void {
  revalidateTag(CREDENTIALS_CACHE_TAG, { expire: 0 })
}
