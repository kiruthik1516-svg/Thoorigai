import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { clientEnv } from '@/lib/env'

/**
 * Checks a password without touching the caller's own session: a throwaway client signs in and is
 * then discarded, so cookies and refresh tokens stay as they are.
 */
export async function isCurrentPassword(email: string, password: string): Promise<boolean> {
  const client = createClient(clientEnv.NEXT_PUBLIC_SUPABASE_URL, clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  return !error && Boolean(data.session)
}
