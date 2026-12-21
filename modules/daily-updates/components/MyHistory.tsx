'use client'

import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { HISTORY_LIMIT } from '../days'
import type { DailyUpdate } from '../types'
import { UpdateCard } from './UpdateCard'

/** How many updates show at first, and how many more each press of "Show earlier" adds. */
const FIRST = 6
const MORE = 10

/**
 * Your own posted updates, newest first. Beside the editor on a wide screen it stays in view while the page
 * scrolls and scrolls inside itself, so the column never runs on as a long strip with a blank space beside it. Only
 * the latest few show at first; "Show earlier" adds more.
 *
 * The pane's height is the window minus the 56px top bar, the 1rem it sticks below, and the 4.5rem the page leaves
 * under its content (2rem of padding and 2.5rem of bottom space). Any taller and, at the very end of the page, the
 * pane is pushed up and its top is cut off.
 */
export function MyHistory({
  updates,
  limit = HISTORY_LIMIT,
}: {
  updates: DailyUpdate[]
  /** The most the page loaded, so that showing that many means there may be older ones it did not load. */
  limit?: number
}) {
  const [shown, setShown] = useState(FIRST)
  const visible = updates.slice(0, shown)
  const hidden = updates.length - visible.length
  // The page loads no more than this many, so when it is all showing there may be older ones it did not load.
  const atLimit = hidden === 0 && updates.length >= limit

  return (
    <section aria-labelledby="history-heading" className="min-w-0 lg:self-stretch">
      <div className="space-y-3 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-56px-5.5rem)] lg:flex-col">
        <h2 id="history-heading" className="shrink-0 text-base font-bold text-[var(--text-heading)]">
          Your history
          {updates.length > 0 && (
            <span className="ml-2 text-xs font-medium text-[var(--mute)]">
              {updates.length} {updates.length === 1 ? 'update' : 'updates'}
            </span>
          )}
        </h2>
        {updates.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-[var(--border)] p-8 text-center">
            <NotebookPen size={22} aria-hidden="true" className="mx-auto text-[var(--mute)]" />
            <p className="mt-2 text-sm text-[var(--mute)]">Your posted updates, and any replies, will appear here.</p>
          </div>
        ) : (
          <ul aria-label="Your history" className="space-y-3 lg:-m-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-1">
            {visible.map((u) => (
              <li key={u.id}>
                <UpdateCard update={u} compact />
              </li>
            ))}
            {hidden > 0 && (
              <li>
                <button
                  type="button"
                  onClick={() => setShown((count) => count + MORE)}
                  className="inline-flex min-h-10 w-full items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-bold text-[var(--text-heading)] cursor-pointer hover:border-[var(--g1)]"
                >
                  Show earlier updates ({hidden} more)
                </button>
              </li>
            )}
            {atLimit && (
              <li>
                <p className="px-1 text-center text-xs text-[var(--mute)]">These are your latest {limit} updates.</p>
              </li>
            )}
          </ul>
        )}
      </div>
    </section>
  )
}
