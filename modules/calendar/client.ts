import { apiErrorMessage } from '@/lib/api/error-message'

/** Sends one change to the calendar API. Resolves to a message to show when it failed, null when it worked. */
export async function sendCalendar(
  method: 'POST' | 'PUT' | 'DELETE',
  body: unknown,
  fallback: string,
  query = '',
): Promise<string | null> {
  try {
    const res = await fetch(`/api/calendar${query}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (res.ok) return null
    return apiErrorMessage(await res.json().catch(() => null), fallback)
  } catch {
    return fallback
  }
}
