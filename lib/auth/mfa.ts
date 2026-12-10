/**
 * Multi-factor sign-in (authenticator app codes). Admins and moderators must have it; anyone else who
 * has set it up is held to it too. The database applies the "has set it up" rule on its own
 * (supabase/migrations/20261223120000_mfa_enforcement.sql), so a stolen password cannot go around the app.
 */
import { isLocalPlaywrightRun } from '@/lib/security/local-test-run'
import type { Role } from '@/lib/types'

const MFA_ROLES: readonly Role[] = ['admin', 'moderator']

/** How recently a code must have been entered before a high-risk change. */
export const MFA_REAUTH_SECONDS = 15 * 60

/** On in production. `MFA_REQUIRED=false` is the emergency off switch; `true` turns it on in development. */
export function mfaEnforced(): boolean {
  if (process.env.MFA_REQUIRED === 'false') return false
  if (process.env.MFA_REQUIRED === 'true') return true
  return process.env.NODE_ENV === 'production' && !isLocalPlaywrightRun()
}

type Factors = readonly { status: string }[] | null | undefined

export function hasAuthenticator(factors: Factors): boolean {
  return factors?.some((factor) => factor.status === 'verified') ?? false
}

export function needsMfa(role: Role | null | undefined, factors: Factors): boolean {
  return (role !== null && role !== undefined && MFA_ROLES.includes(role)) || hasAuthenticator(factors)
}

type Claims = { aal?: unknown; amr?: unknown } | null | undefined

/** `aal2` means this session has entered an authenticator code. */
export function hasPassedMfa(claims: Claims): boolean {
  return claims?.aal === 'aal2'
}

export function hasRecentMfa(claims: Claims, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!hasPassedMfa(claims) || !Array.isArray(claims?.amr)) return false
  return claims.amr.some((entry) => {
    const { method, timestamp } = (entry ?? {}) as { method?: unknown; timestamp?: unknown }
    return method === 'totp' && nowSeconds - Number(timestamp) <= MFA_REAUTH_SECONDS
  })
}
