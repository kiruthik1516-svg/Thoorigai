/**
 * Browser side: if an API answer asks for an authenticator code, go and enter it, then come back.
 * Returns true when it is leaving the page.
 */
export function redirectIfMfaAsked(body: unknown, returnTo?: string): boolean {
  const code = (body as { error?: { code?: string } } | null)?.error?.code
  if (code !== 'MFA_REQUIRED' && code !== 'MFA_REAUTH_REQUIRED') return false
  const next = returnTo ?? `${window.location.pathname}${window.location.search}`
  window.location.assign(`/mfa?next=${encodeURIComponent(next)}`)
  return true
}
