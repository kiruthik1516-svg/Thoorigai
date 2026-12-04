import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { clientEnv } from '@/lib/env'
import * as Sentry from '@sentry/nextjs'
import { logger } from '@/lib/logger'
import { isManagerSessionExpired } from '@/lib/auth/session-age'

function unavailableStatus(error: unknown): 500 | 503 {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return /fetch|network|connection|timeout|timed out|ECONN|unavailable/i.test(message) ? 503 : 500
}

function unauthenticated(request: NextRequest, requestId: string) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication is required.', requestId } },
      { status: 401, headers: { 'x-request-id': requestId } },
    )
  }
  const loginUrl = request.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.search = ''
  // F-45: return to the requested page after signing in (validated again on the login page).
  const requested = `${request.nextUrl.pathname}${request.nextUrl.search}`
  if (requested !== '/') loginUrl.searchParams.set('next', requested)
  return NextResponse.redirect(loginUrl)
}

function authenticationFailure(status: 500 | 503, message: string, error: unknown, requestId: string) {
  const errorType = error instanceof Error ? error.name : typeof error
  logger.error({ requestId, route: '/api/auth/session', errorType, status }, 'Supabase authentication failed')
  Sentry.withScope((scope) => {
    scope.setTag('request_id', requestId)
    scope.setTag('route', '/api/auth/session')
    scope.setTag('error_type', errorType)
    Sentry.captureException(error)
  })
  return NextResponse.json(
    { error: { code: status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR', message, requestId } },
    { status, headers: { 'x-request-id': requestId } },
  )
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const incomingRequestId = request.headers.get('x-request-id')?.trim()
  const requestId =
    incomingRequestId && incomingRequestId.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(incomingRequestId)
      ? incomingRequestId
      : crypto.randomUUID()
  const publicPath =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/pending-approval' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/api/auth/forgot-password' ||
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/signup' ||
    pathname === '/api/auth/verify-invite' ||
    pathname === '/api/auth/redeem-invite' ||
    pathname === '/api/health' ||
    pathname === '/api/ready' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/robots.txt' ||
    pathname === '/verify' ||
    pathname.startsWith('/verify/') ||
    pathname.startsWith('/api/verify/')
  if (publicPath) return NextResponse.next({ request })

  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )

  try {
    const { data, error } = await supabase.auth.getClaims()
    if (error) {
      const status = unavailableStatus(error)
      if (status === 500 && error.name === 'AuthSessionMissingError') {
        return unauthenticated(request, requestId)
      }
      if (status !== 500) {
        return authenticationFailure(status, 'Authentication service is unavailable.', error, requestId)
      }
      if (typeof error.status === 'number' && error.status < 500) {
        return unauthenticated(request, requestId)
      }
      return authenticationFailure(status, 'An unexpected authentication error occurred.', error, requestId)
    }
    if (data?.claims) {
      if (!isManagerSessionExpired(data.claims)) return response
      // F-27: admin and moderator sessions older than 12 hours must sign in again. signOut clears the
      // auth cookies on `response`; copy them onto the redirect/401 we return. The event keeps its
      // original name so existing log searches still match; `role` tells the two apart.
      logger.info(
        { event: 'admin_session_expired', role: String(data.claims.app_metadata?.role ?? ''), requestId },
        'Admin or moderator session exceeded maximum age',
      )
      await supabase.auth.signOut({ scope: 'local' })
      const expired = unauthenticated(request, requestId)
      response.cookies.getAll().forEach((cookie) => expired.cookies.set(cookie))
      return expired
    }
  } catch (error) {
    const status = unavailableStatus(error)
    return authenticationFailure(
      status,
      status === 503 ? 'Authentication service is unavailable.' : 'An unexpected authentication error occurred.',
      error,
      requestId,
    )
  }
  return unauthenticated(request, requestId)
}
