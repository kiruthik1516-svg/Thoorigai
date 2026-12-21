import { apiErrorMessage } from '@/lib/api/error-message'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'

/**
 * Sends a signature request. Answers the `data` of the reply, or null when the person was sent to enter their
 * sign-in code (the caller just stops). Throws an Error in words fit to show when the request failed.
 */
export async function sendSignatureRequest<T>(
  url: string,
  init: RequestInit | undefined,
  failed: string,
): Promise<{ data: T } | null> {
  const response = await fetch(url, init)
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    if (redirectIfMfaAsked(body)) return null
    const details = (body as { error?: { details?: { message?: string }[] } } | null)?.error?.details
    throw new Error(details?.[0]?.message || apiErrorMessage(body, failed))
  }
  return { data: (body as { data: T }).data }
}

/** A JSON request body. */
export const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
