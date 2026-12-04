'use client'

import { reportClientError } from '@/lib/observability/client-sentry'
import { RotateCw, ShieldAlert } from 'lucide-react'
import { useEffect } from 'react'
import { brandIdentity } from '@/lib/brand-identity'
import { VerifyChrome } from './VerifyChrome'

/**
 * Unexpected failure while rendering a public verification page. A database outage does not land here (the page
 * shows its own "temporarily unavailable" state); this is the last resort, so it never claims anything about
 * the credential either way.
 */
export default function VerifyError({ error, retry }: { error: unknown; retry: () => void }) {
  const reference =
    typeof error === 'object' && error !== null && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null

  useEffect(() => {
    reportClientError(error, (scope) => {
      if (reference) scope.setTag('next_error_digest', reference)
      scope.setTag('route', '/verify')
    })
  }, [error, reference])

  return (
    <VerifyChrome>
      <div className="mx-auto max-w-xl rounded-[26px] border border-black/5 bg-white p-7 sm:p-10">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <ShieldAlert size={24} aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Something went wrong on our side</h1>
        <div className="mt-2 text-sm text-[#64748b]">
          This page could not be shown just now. It says nothing about whether the credential is valid. Please try
          again.
        </div>
        {/* Font size on the wrapper: globals.css gives buttons `font: inherit`, which beats text-* on the button. */}
        <div className="mt-6 text-sm font-semibold">
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-2 rounded-full bg-[#0f172a] px-5 py-2.5 text-white hover:bg-[#1e293b]"
          >
            <RotateCw size={15} aria-hidden="true" />
            Try again
          </button>
        </div>
        <div className="mt-6 text-xs text-[#64748b]">
          If it keeps happening, write to{' '}
          <a className="underline" href={`mailto:${brandIdentity.supportEmail}`}>
            {brandIdentity.supportEmail}
          </a>
          {reference ? (
            <>
              {' '}
              and quote <span className="font-mono">{reference}</span>
            </>
          ) : null}
          .
        </div>
      </div>
    </VerifyChrome>
  )
}
