import type { Scope } from '@sentry/nextjs'
import { scrubSentryEvent } from './scrub-sentry-event'

// Only types come from the static import above; the SDK itself is loaded on demand.
type SentryModule = typeof import('@sentry/nextjs')

let sentry: Promise<SentryModule> | null = null
const earlyErrors: unknown[] = []

function rememberError(event: ErrorEvent) {
  earlyErrors.push(event.error ?? event.message)
}
function rememberRejection(event: PromiseRejectionEvent) {
  earlyErrors.push(event.reason)
}

/** Loads and starts the browser SDK, once. */
export function loadSentry(): Promise<SentryModule> {
  sentry ??= import('@sentry/nextjs').then((Sentry) => {
    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV,
      release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        databaseQueryData: false,
        stackFrameVariables: false,
      },
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0,
      beforeSend: scrubSentryEvent,
    })
    window.removeEventListener('error', rememberError)
    window.removeEventListener('unhandledrejection', rememberRejection)
    for (const error of earlyErrors.splice(0)) Sentry.captureException(error)
    return Sentry
  })
  return sentry
}

/**
 * Starts Sentry without letting its ~80 KB of JavaScript compete with the first paint and hydration. Uncaught
 * errors before it starts are kept and sent when it does.
 * - Public credential pages (/verify) load it only when an error happens: they are short visits by people outside
 *   the organisation, where load speed matters most and page-load traces are of little use.
 * - Every other page loads it once the page has loaded and the browser is idle. The page-load trace is not lost:
 *   the SDK measures it from the navigation's own timings.
 */
export function startSentryAfterLoad() {
  window.addEventListener('error', rememberError)
  window.addEventListener('unhandledrejection', rememberRejection)
  if (window.location.pathname === '/verify' || window.location.pathname.startsWith('/verify/')) {
    const onFirstError = () => {
      window.removeEventListener('error', onFirstError)
      window.removeEventListener('unhandledrejection', onFirstError)
      void loadSentry()
    }
    window.addEventListener('error', onFirstError)
    window.addEventListener('unhandledrejection', onFirstError)
    return
  }
  const start = () => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === 'function')
      window.requestIdleCallback(() => void loadSentry(), { timeout: 4000 })
    else setTimeout(() => void loadSentry(), 1000)
  }
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}

/** Reports an error caught by an error boundary, loading Sentry first if it has not started yet. */
export function reportClientError(error: unknown, configure?: (scope: Scope) => void) {
  void loadSentry().then((Sentry) =>
    Sentry.withScope((scope) => {
      configure?.(scope)
      Sentry.captureException(error)
    }),
  )
}
