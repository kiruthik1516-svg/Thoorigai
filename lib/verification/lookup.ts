import 'server-only'
import { cache } from 'react'
import * as Sentry from '@sentry/nextjs'
import { createClient } from '@/lib/supabase/server'
import { logger, logProductEvent } from '@/lib/logger'
import { parseVerificationCode } from './code'
import { credentialFromRow, type Credential } from './credential'

/**
 * Looks a code up through `public_verify_document`, the only public path to credential data (exact match on the
 * random code; revoked and unknown codes look the same). Cached per request so the page and its metadata share
 * one database call.
 */
export const lookupCredential = cache(async (rawCode: string): Promise<Credential> => {
  const requestId = crypto.randomUUID()
  const code = parseVerificationCode(rawCode)
  if (!code) {
    logProductEvent('verification_hit', requestId, { valid: false })
    return { status: 'invalid' }
  }

  try {
    const supabase = await createClient(requestId)
    const { data, error } = await supabase.rpc('public_verify_document', { p_code: code })
    if (error) throw error
    const credential = credentialFromRow(code, Array.isArray(data) ? data[0] : undefined)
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
