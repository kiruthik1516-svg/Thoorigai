'use client'

import { AlertTriangle, RotateCcw } from 'lucide-react'
import type { IncompleteRemoval } from '@/lib/users/removal'

function formatRemovedAt(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? 'earlier'
    : date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

/**
 * Removals whose second step failed: the profile is cleared (so it is no longer in the users list)
 * but the sign-in email is still held. Retry runs the same removal again, which finishes the job.
 */
export function IncompleteRemovalsNotice({
  removals,
  retryingId,
  onRetry,
}: {
  removals: IncompleteRemoval[]
  retryingId: string | null
  onRetry: (userId: string) => void
}) {
  if (removals.length === 0) return null
  return (
    <section
      aria-labelledby="incomplete-removals-title"
      className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-xs text-amber-900"
    >
      <h2 id="incomplete-removals-title" className="flex items-center gap-1.5 text-sm font-bold">
        <AlertTriangle size={15} aria-hidden />
        Removal incomplete ({removals.length})
      </h2>
      <p className="mt-1 text-amber-800">
        These accounts were cleared, but their sign-in email could not be released, so it cannot be used to register
        again yet. They cannot sign in. Retry to finish the removal.
      </p>
      <ul className="mt-3 divide-y divide-amber-200">
        {removals.map((removal) => (
          <li key={removal.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <strong className="font-semibold">Former staff member</strong>{' '}
              <span className="font-mono text-amber-700">…{removal.id.slice(-6)}</span>
              <span className="text-amber-700"> · removed {formatRemovedAt(removal.removedAt)}</span>
            </span>
            <button
              type="button"
              onClick={() => onRetry(removal.id)}
              disabled={retryingId !== null}
              aria-label={`Retry removal of account ending ${removal.id.slice(-6)}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-white px-3 py-1 font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw size={13} aria-hidden />
              {retryingId === removal.id ? 'Retrying…' : 'Retry'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
