import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import * as Sentry from '@sentry/nextjs'
import { clientEnv } from '@/lib/env'
import { logger, logProductEvent } from '@/lib/logger'
import type { Database } from '@/lib/supabase/database.types'
import { parseVerificationCode } from './code'
import { credentialFromRow, type Credential } from './credential'
import { CREDENTIALS_CACHE_TAG } from './cache-tag'
import { invoiceSheetFromRow, type InvoiceRow } from './invoice-sheet'

/**
 * How long a lookup result may be reused. Revoking a certificate, cancelling a payment or deleting a student
 * clears the cache straight away (see invalidate.ts); this limit only bounds changes made outside the app, such
 * as an edit in the SQL editor.
 */
export const CREDENTIAL_CACHE_SECONDS = 300

type VerifyRow = Database['public']['Functions']['public_verify_document']['Returns'][number]

/**
 * One `public_verify_document` call, shared across requests. The function answers the same for every caller,
 * so it runs with the publishable key and no session (cookies cannot be read inside a cache). Errors are thrown,
 * and so never cached. Bump the key when the function's columns change, so old entries are not reused.
 */
const cachedRow = unstable_cache(
  async (code: string): Promise<VerifyRow | null> => {
    const supabase = createSupabaseClient<Database>(
      clientEnv.NEXT_PUBLIC_SUPABASE_URL,
      clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    )
    const { data, error } = await supabase.rpc('public_verify_document', { p_code: code })
    if (error) throw error
    return Array.isArray(data) ? (data[0] ?? null) : null
  },
  ['public-verify-document', '20261205120000'],
  { tags: [CREDENTIALS_CACHE_TAG], revalidate: CREDENTIAL_CACHE_SECONDS },
)

/**
 * Looks a code up through `public_verify_document`, the only public path to credential data (exact match on the
 * random code; revoked and unknown codes look the same). Also deduplicated per request, so the page and its
 * metadata share one lookup.
 */
export const lookupCredential = cache(async (rawCode: string): Promise<Credential> => {
  const requestId = crypto.randomUUID()
  const code = parseVerificationCode(rawCode)
  if (!code) {
    logProductEvent('verification_hit', requestId, { valid: false })
    return { status: 'invalid' }
  }

  try {
    const credential = credentialFromRow(code, await cachedRow(code))
    logProductEvent('verification_hit', requestId, { valid: credential.status === 'valid' })
    return credential
  } catch (error) {
    logger.error(
      { requestId, errorType: error instanceof Error ? error.name : typeof error },
      'Credential page verification failed',
    )
    Sentry.captureException(error, { tags: { request_id: requestId, route: '/verify/[code]' } })
    return { status: 'unavailable' }
  }
})

/** The printed contents of an invoice, cached and cleared like the credential itself. */
const cachedInvoice = unstable_cache(
  async (code: string): Promise<InvoiceRow | null> => {
    const supabase = createSupabaseClient<Database>(
      clientEnv.NEXT_PUBLIC_SUPABASE_URL,
      clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    )
    const { data, error } = await supabase.rpc('public_verify_invoice', { p_code: code })
    if (error) throw error
    return (data as InvoiceRow | null) ?? null
  },
  ['public-verify-invoice', '20261226120000'],
  { tags: [CREDENTIALS_CACHE_TAG], revalidate: CREDENTIAL_CACHE_SECONDS },
)

/** The whole invoice behind a verified code, or null when it cannot be read. */
export async function lookupInvoiceSheet(code: string) {
  try {
    const row = await cachedInvoice(code)
    return row ? invoiceSheetFromRow(code, row) : null
  } catch (error) {
    logger.error({ errorType: error instanceof Error ? error.name : typeof error }, 'Public invoice lookup failed')
    Sentry.captureException(error, { tags: { route: '/verify/[code]' } })
    return null
  }
}
