import Link from 'next/link'
import { ArrowRight, NotebookPen } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import type { UpdatePrompt } from '../days'

/** A nudge on the person's own dashboard when their daily update is missing. */
export function DailyUpdatePrompt({ prompt }: { prompt: UpdatePrompt | null | undefined }) {
  if (!prompt) return null
  const yesterday = prompt.kind === 'yesterday'
  return (
    <div className="mb-6 flex shrink-0 flex-col gap-3 rounded-[22px] border border-[var(--g5)] bg-[var(--g4)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--g5)] bg-[var(--card)] text-[var(--g1)]"
          aria-hidden="true"
        >
          <NotebookPen size={18} />
        </span>
        <div>
          <h2 className="text-sm font-bold text-[var(--text-heading)]">
            {yesterday
              ? `You have not posted your daily update for ${formatIndiaDate(prompt.date, { weekday: true })}`
              : 'Post today’s daily update before you finish'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--mute)]">
            {yesterday
              ? 'You can still post it today. After that the day is locked.'
              : 'Say what you did today. Your draft is ready from your work in the app.'}
          </p>
        </div>
      </div>
      <Link href="/daily-updates" className="btn-secondary min-h-11 shrink-0" style={{ textDecoration: 'none' }}>
        {yesterday ? 'Post it now' : 'Post today’s update'} <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  )
}
