import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { clientEnv } from '@/lib/env'

/** Where the emailed link lands. The page reads the recovery tokens from the URL fragment. */
export function passwordResetRedirectUrl() {
  return new URL('/reset-password', clientEnv.NEXT_PUBLIC_APP_URL).toString()
}

/**
 * Emails a password-reset link. A stateless client with the implicit flow is used on purpose: the
 * link then carries its own tokens, so it opens on any device or browser (the PKCE flow would need
 * a verifier cookie from the browser that asked for the email). Returns the Auth error, if any.
 */
export async function sendPasswordResetEmail(email: string) {
  const client = createClient(clientEnv.NEXT_PUBLIC_SUPABASE_URL, clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: passwordResetRedirectUrl() })
  return error
}

/**
 * Builds a one-time reset link without sending any email, for an admin to hand over (WhatsApp, in
 * person) when mail is down or never arrives. The link points straight at this app and carries the
 * token itself, so it does not depend on SMTP or on the Supabase redirect allow-list. Generating a
 * new link replaces any earlier unused one for the same account.
 */
export async function generatePasswordResetLink(adminClient: SupabaseClient, email: string) {
  const { data, error } = await adminClient.auth.admin.generateLink({ type: 'recovery', email })
  const token = data?.properties?.hashed_token
  if (error || !token) return { link: null, error }
  const url = new URL(passwordResetRedirectUrl())
  url.searchParams.set('token_hash', token)
  url.searchParams.set('type', 'recovery')
  return { link: url.toString(), error: null }
}
