import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/** The cookie that carries the sign-in's state and PKCE verifier from "Connect" to the callback. */
export const OAUTH_COOKIE = 'google_oauth'
export const OAUTH_COOKIE_PATH = '/api/integrations/google'
export const OAUTH_MAX_AGE_SECONDS = 10 * 60

const cookieSchema = z.object({ state: z.string().min(1), verifier: z.string().min(1), expires: z.number() })

export function encodeOAuthCookie(request: { state: string; verifier: string }, now = Date.now()): string {
  return Buffer.from(JSON.stringify({ ...request, expires: now + OAUTH_MAX_AGE_SECONDS * 1000 }), 'utf8').toString(
    'base64url',
  )
}

/**
 * The verifier from a valid, unexpired cookie whose state matches the one Google sent back, else null. The
 * comparison is constant-time and a missing, garbled or stale cookie is simply "no".
 */
export function readOAuthCookie(cookie: string | undefined, returnedState: string | null, now = Date.now()) {
  if (!cookie || !returnedState) return null
  try {
    const parsed = cookieSchema.safeParse(JSON.parse(Buffer.from(cookie, 'base64url').toString('utf8')))
    if (!parsed.success || parsed.data.expires < now) return null
    const expected = Buffer.from(parsed.data.state)
    const given = Buffer.from(returnedState)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    return { verifier: parsed.data.verifier }
  } catch {
    return null
  }
}
