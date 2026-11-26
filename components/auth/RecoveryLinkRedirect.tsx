'use client'

import { useEffect } from 'react'

/**
 * A password-reset link that Supabase builds itself lands on the site's root address with the
 * recovery session in the URL fragment (#access_token=...&type=recovery). Wherever that happens
 * (sign-in page, dashboard when already signed in), send the person to the reset form with the
 * fragment intact so they choose a new password instead of just being signed in.
 */
export function RecoveryLinkRedirect() {
  useEffect(() => {
    const { pathname, hash } = window.location
    if (pathname === '/reset-password' || hash.length < 2) return
    const params = new URLSearchParams(hash.slice(1))
    if (params.get('type') === 'recovery' && params.get('access_token')) {
      window.location.replace(`/reset-password${hash}`)
    }
  }, [])
  return null
}
