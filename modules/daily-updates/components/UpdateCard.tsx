'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, MessageSquare, Palmtree, Sparkles } from 'lucide-react'
import { apiErrorMessage } from '@/lib/api/error-message'
import { formatIndiaDate, formatIndiaDateTime } from '@/lib/dates'
import { activityLines } from '../draft'
import type { DailyUpdate } from '../types'
import { CARD } from './styles'

/** POSTs JSON and returns an error message, or null when it worked. */
export async function postJson(url: string, body: unknown, fallback: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return null
    return apiErrorMessage(await res.json().catch(() => null), fallback)
  } catch {
    return fallback
  }
}

/** Replies sent with one tap. A manager answering someone's update, and the writer answering a manager. */
export const MANAGER_QUICK_REPLIES = ['Noted', 'Good work', 'Please add more detail', 'Call me'] as const
export const WRITER_QUICK_REPLIES = ['Noted', 'Done', 'Will do', 'Thank you'] as const

/**
 * One daily update: what was done, the plan, blockers, the app activity behind it,
 * who acknowledged it, and the replies. Managers can acknowledge someone else's update.
 */
export function UpdateCard({
  update,
  heading,
  canAcknowledge = false,
  showDate = true,
  compact = false,
}: {
  update: DailyUpdate
  /** Shown instead of the date, e.g. the person's name in the team view. */
  heading?: React.ReactNode
  canAcknowledge?: boolean
  showDate?: boolean
  /** Narrow column (your own history): tighter, without the app activity list. */
  compact?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lines = activityLines(update.activity)
  const onLeave = update.status === 'leave'
  const hasBlockers = !onLeave && Boolean(update.blockers)

  const acknowledge = async () => {
    setBusy(true)
    setError(null)
    const message = await postJson(
      '/api/daily-updates/acknowledge',
      { updateId: update.id },
      'Could not acknowledge the update.',
    )
    setBusy(false)
    if (message) setError(message)
    else router.refresh()
  }

  return (
    <article
      className={`${CARD} ${compact ? 'p-4' : 'p-4 sm:p-5'} ${hasBlockers ? '!border-amber-300 border-l-4' : ''}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {heading}
          {showDate && (
            <h3 className="text-sm font-bold text-[var(--text-heading)]">
              {formatIndiaDate(update.workDate, { weekday: true })}
            </h3>
          )}
          <p className={`text-xs text-[var(--mute)] ${heading ? 'mt-1 pl-[2.875rem]' : ''}`}>
            {update.updatedAt !== update.createdAt ? 'Edited ' : 'Posted '}
            {formatIndiaDateTime(update.updatedAt)}
          </p>
        </div>
        {onLeave ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
            <Palmtree size={12} aria-hidden="true" /> On leave
          </span>
        ) : update.acknowledgedAt ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={12} aria-hidden="true" /> Seen by {update.acknowledgedByName ?? 'a manager'}
          </span>
        ) : canAcknowledge ? (
          <button type="button" className="btn-secondary min-h-9 text-xs" onClick={acknowledge} disabled={busy}>
            <CheckCircle2 size={14} aria-hidden="true" /> {busy ? 'Saving…' : 'Mark as seen'}
          </button>
        ) : null}
      </header>

      {!onLeave && (
        <div className={`mt-4 space-y-3 text-sm ${heading ? 'sm:pl-[2.875rem]' : ''}`}>
          <Section title="What I did" icon={<Check size={13} />} tone="bg-emerald-50 text-emerald-700">
            {update.done}
          </Section>
          {update.nextPlan && (
            <Section title="Plan for tomorrow" icon={<ArrowRight size={13} />} tone="bg-sky-50 text-sky-700">
              {update.nextPlan}
            </Section>
          )}
          {update.blockers && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
              <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <AlertTriangle size={13} aria-hidden="true" /> Blockers / help needed
              </h4>
              <p className="mt-1 whitespace-pre-line break-words text-amber-900">{update.blockers}</p>
            </div>
          )}
          {!compact && lines.length > 0 && (
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mute)]">
                <Sparkles size={12} aria-hidden="true" /> In the app that day
              </h4>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {lines.map((line) => (
                  <li key={line} className="text-xs text-[var(--mute)]">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold">
          {error}
        </p>
      )}

      <ReplyThread
        update={update}
        // A manager looking at someone else's update can answer in one tap. The writer can once there is something
        // to answer.
        quickReplies={canAcknowledge ? MANAGER_QUICK_REPLIES : update.replies.length > 0 ? WRITER_QUICK_REPLIES : []}
      />
    </article>
  )
}

function Section({
  title,
  icon,
  tone,
  children,
}: {
  title: string
  icon: React.ReactNode
  tone: string
  children: React.ReactNode
}) {
  return (
    <div className="flex gap-2.5">
      <span aria-hidden="true" className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg ${tone}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <h4 className="text-xs font-bold text-[var(--mute)]">{title}</h4>
        <p className="mt-0.5 whitespace-pre-line break-words text-[var(--text)]">{children}</p>
      </div>
    </div>
  )
}

function ReplyThread({ update, quickReplies }: { update: DailyUpdate; quickReplies: readonly string[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fieldId = `reply-${update.id}`

  /** Sends a reply. Answers whether it went through. */
  const submit = async (text: string) => {
    setBusy(true)
    setError(null)
    const message = await postJson(
      '/api/daily-updates/replies',
      { updateId: update.id, body: text },
      'Could not send the reply.',
    )
    setBusy(false)
    if (message) {
      setError(message)
      return false
    }
    router.refresh()
    return true
  }

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!body.trim()) return
    if (await submit(body)) {
      setBody('')
      setOpen(false)
    }
  }

  return (
    <div className="mt-3 border-t border-[var(--border)] pt-3">
      {update.replies.length > 0 && (
        <ul aria-label="Replies" className="mb-2 space-y-2">
          {update.replies.map((reply) => (
            <li key={reply.id} className="rounded-xl bg-[var(--panel)] px-3 py-2 text-sm">
              <p className="text-xs font-semibold text-[var(--text-heading)]">
                {reply.authorName}{' '}
                <span className="font-normal text-[var(--mute)]">· {formatIndiaDateTime(reply.createdAt)}</span>
              </p>
              <p className="mt-0.5 whitespace-pre-line text-[var(--text)]">{reply.body}</p>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor={fieldId} className="sr-only">
            Reply
          </label>
          <textarea
            id={fieldId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={2}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm focus:border-[var(--g1)] focus:outline-none"
            placeholder="Write a reply"
            // The person opened the box to type in it.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
          />
          {error && (
            <p role="alert" className="text-xs font-semibold">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary min-h-9 text-xs" disabled={busy || !body.trim()}>
              {busy ? 'Sending…' : 'Send reply'}
            </button>
            <button type="button" className="btn-ghost min-h-9 text-xs" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--text-heading)] hover:underline"
            >
              <MessageSquare size={14} aria-hidden="true" /> Reply
            </button>
            {quickReplies.length > 0 && (
              <div role="group" aria-label="Quick replies" className="flex flex-wrap gap-1.5">
                {quickReplies.map((text) => (
                  <button
                    key={text}
                    type="button"
                    disabled={busy}
                    onClick={() => void submit(text)}
                    className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] bg-[var(--panel)] px-3.5 text-xs font-semibold text-[var(--text-heading)] transition-colors cursor-pointer hover:border-[var(--g1)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="text-xs font-semibold">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
