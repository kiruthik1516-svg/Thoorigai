import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { validateMutationRequest } from '@/lib/security/csrf'
import { rateLimit, RateLimitUnavailableError } from '@/lib/security/rate-limit'
import { withApi } from '@/lib/http/handler'
import { logger } from '@/lib/logger'
import { sendPasswordResetEmail } from '@/lib/auth/password-reset'

const forgotSchema = z.object({ email: z.string().trim().email().max(254) })

// The answer never depends on whether the email has an account, so this cannot be used to find out
// who is registered. Disabled accounts are refused at the reset step (and by the auth ban itself).
const GENERIC_SUCCESS = {
  data: { message: 'If an account exists for that email, a password reset link has been sent.' },
}

async function postForgotPassword(request: Request, requestId: string) {
  const csrfResponse = validateMutationRequest(request)
  if (csrfResponse) return csrfResponse

  const headers = { 'x-request-id': requestId }
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const parsed = forgotSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400, headers })
    }
    const email = parsed.data.email.toLowerCase()
    // Emails cost money and can be used to pester someone, so the per-account limit is tight.
    const account = createHash('sha256').update(email).digest('hex').slice(0, 32)
    const limits = await Promise.all([
      rateLimit(`forgot:${ip}:${account}`, 3, '15 m', { failClosed: true }),
      rateLimit(`forgot:${ip}`, 20, '15 m', { failClosed: true }),
    ])
    const blocked = limits.find((limit) => !limit.success)
    if (blocked) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a few minutes and try again.' },
        { status: 429, headers: { ...headers, 'Retry-After': String(blocked.retryAfterSeconds) } },
      )
    }

    const error = await sendPasswordResetEmail(email)
    if (error) {
      // Logged for operators (SMTP trouble, Supabase email limits) but never shown to the caller.
      logger.warn({ event: 'password_reset_email_failed', requestId, code: error.code, status: error.status })
    }
    return NextResponse.json(GENERIC_SUCCESS, { headers })
  } catch (err: unknown) {
    logger.error({ requestId, errorType: err instanceof Error ? err.name : typeof err }, 'Forgot password failed')
    const status = err instanceof RateLimitUnavailableError ? 503 : 500
    return NextResponse.json({ error: 'Unable to process the request. Please try again.' }, { status, headers })
  }
}

export const POST = withApi({ public: true }, async ({ request, requestId }) => postForgotPassword(request, requestId))
