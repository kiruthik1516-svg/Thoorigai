'use client'

import { reportClientError } from '@/lib/observability/client-sentry'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useEffect } from 'react'

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const errorReference = error.digest ?? 'Unavailable'
  useEffect(() => {
    reportClientError(error, (scope) => {
      scope.setTag('next_error_digest', errorReference)
    })
  }, [error, errorReference])

  return (
    <section
      role="alert"
      className="flex min-h-[420px] items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-lg rounded-[18px] border border-[var(--border)] bg-[var(--card)] px-6 py-8 text-center shadow-sm sm:px-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
          <AlertTriangle size={22} aria-hidden="true" />
        </div>

        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--mute)]">
          Page unavailable
        </p>
        <h1 className="mt-2 text-xl font-bold text-[var(--text)] sm:text-2xl">
          We couldn&rsquo;t load this page
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--mute)]">
          Something interrupted the page while it was loading. Retry, or share the reference below if it continues.
        </p>

        <button
          type="button"
          className="btn-primary mx-auto mt-6 inline-flex items-center gap-2"
          onClick={reset}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Try again
        </button>

        <div className="mt-6 border-t border-[var(--border)] pt-4">
          <p className="text-[11px] font-semibold text-[var(--mute)]">
            Error reference
          </p>
          <code className="mt-1 block break-all rounded-lg bg-[var(--panel)] px-3 py-2 font-mono text-xs text-[var(--text)]">
            {errorReference}
          </code>
        </div>
      </div>
    </section>
  )
}
