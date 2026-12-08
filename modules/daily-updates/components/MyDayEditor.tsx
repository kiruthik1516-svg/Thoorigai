'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Palmtree, Sparkles } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import { activityDraft, activityLines } from '../draft'
import type { DailyActivity, DailyUpdate, DailyUpdateStatus } from '../types'
import { postJson } from './UpdateCard'

type Day = { date: string; label: string; update: DailyUpdate | null; activity: DailyActivity }

function initialForm(day: Day) {
  return {
    status: (day.update?.status ?? 'posted') as DailyUpdateStatus,
    // A saved update keeps its words; a new one starts from the day's app activity.
    done: day.update ? day.update.done : activityDraft(day.activity),
    nextPlan: day.update?.nextPlan ?? '',
    blockers: day.update?.blockers ?? '',
  }
}

const fieldClass =
  'w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--g1)] focus:outline-none'

/** Write or edit your update for today or yesterday (older days are locked). */
export function MyDayEditor({ today, yesterday }: { today: Day; yesterday: Day }) {
  const router = useRouter()
  // Today first; yesterday (still editable) is one tap away.
  const [which, setWhich] = useState<'today' | 'yesterday'>('today')
  const day = which === 'today' ? today : yesterday
  const [form, setForm] = useState(() => initialForm(today))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null)
  // A day marked as leave shows a short card; "Cancel leave & write update" opens the form again.
  const [writing, setWriting] = useState(false)
  const lines = activityLines(day.activity)
  const onLeave = form.status === 'leave' && !writing
  const dayWord = which === 'today' ? 'today' : 'that day'

  const switchDay = (next: 'today' | 'yesterday') => {
    if (next === which) return
    setWhich(next)
    setForm(initialForm(next === 'today' ? today : yesterday))
    setMessage(null)
    setWriting(false)
  }

  const save = async (status: DailyUpdateStatus) => {
    setBusy(true)
    setMessage(null)
    const error = await postJson(
      '/api/daily-updates',
      { workDate: day.date, status, done: form.done, nextPlan: form.nextPlan, blockers: form.blockers },
      'Could not save your update.',
    )
    setBusy(false)
    if (error) {
      setMessage({ kind: 'error', text: error })
      return
    }
    setForm((f) => ({ ...f, status }))
    setWriting(false)
    setMessage({ kind: 'saved', text: status === 'leave' ? 'Marked as leave.' : 'Update saved.' })
    router.refresh()
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void save('posted')
  }

  return (
    <section aria-labelledby="my-day-heading" className="panel overflow-hidden">
      <div className="panel-header flex-wrap gap-3">
        <div>
          <h2 id="my-day-heading">Your update</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--mute)]">
            {formatIndiaDate(day.date, { weekday: true })}
            <StatusChip update={day.update} />
          </p>
        </div>
        <div role="group" aria-label="Day" className="inline-flex rounded-full border border-[var(--border)] p-1">
          {(['today', 'yesterday'] as const).map((key) => {
            const saved = (key === 'today' ? today : yesterday).update
            return (
              <button
                key={key}
                type="button"
                aria-pressed={which === key}
                onClick={() => switchDay(key)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
                  which === key ? 'bg-[var(--g1)] text-white' : 'text-[var(--mute)] hover:text-[var(--text)]'
                }`}
              >
                {key === 'today' ? today.label : yesterday.label}
                {saved && <CheckCircle2 size={13} aria-hidden="true" />}
                {saved && <span className="sr-only">, posted</span>}
              </button>
            )
          })}
        </div>
      </div>

      {onLeave ? (
        <div className="p-4 pt-1">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-6 py-8 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-white text-sky-600 shadow-sm">
              <Palmtree size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="text-base font-bold text-sky-900">You are on leave {dayWord}</p>
              <p className="mt-1 text-sm text-sky-800">Nothing else to post. Your manager sees you as on leave.</p>
            </div>
            <button type="button" className="btn-secondary min-h-11" onClick={() => setWriting(true)}>
              Cancel leave &amp; write update
            </button>
          </div>
          {message && <Message message={message} />}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 p-4 pt-1">
          {lines.length > 0 && (
            <div className="rounded-xl border border-[var(--g5)] bg-[var(--g4)] p-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-[var(--g1)]">
                <Sparkles size={13} aria-hidden="true" /> From the app on this day
              </p>
              <ul className="mt-1 list-disc pl-5 text-[var(--text)]">
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {day.update && (
                <button
                  type="button"
                  className="mt-2 min-h-8 font-semibold text-[var(--g1)] hover:underline"
                  onClick={() =>
                    setForm((f) => ({ ...f, done: `${f.done.trimEnd()}\n${activityDraft(day.activity)}`.trimStart() }))
                  }
                >
                  Add these to “What I did”
                </button>
              )}
            </div>
          )}

          <div>
            <label htmlFor="update-done" className="form-label">
              What I did <span aria-hidden="true">*</span>
            </label>
            <p id="update-done-hint" className="text-xs text-[var(--mute)]">
              Classes taken, calls and follow-ups, demos, anything done outside the app.
            </p>
            <textarea
              id="update-done"
              aria-describedby="update-done-hint"
              value={form.done}
              onChange={(e) => setForm((f) => ({ ...f, done: e.target.value }))}
              maxLength={4000}
              rows={6}
              className={`${fieldClass} mt-1`}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="update-next" className="form-label">
                Plan for tomorrow
              </label>
              <textarea
                id="update-next"
                value={form.nextPlan}
                onChange={(e) => setForm((f) => ({ ...f, nextPlan: e.target.value }))}
                maxLength={2000}
                rows={3}
                className={`${fieldClass} mt-1`}
              />
            </div>
            <div>
              <label htmlFor="update-blockers" className="form-label">
                Blockers / help needed
              </label>
              <textarea
                id="update-blockers"
                value={form.blockers}
                onChange={(e) => setForm((f) => ({ ...f, blockers: e.target.value }))}
                maxLength={2000}
                rows={3}
                className={`${fieldClass} mt-1`}
                placeholder="Anything a manager should know or help with"
              />
            </div>
          </div>

          {message && <Message message={message} />}

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
            <button type="submit" className="btn-primary min-h-11" disabled={busy || !form.done.trim()}>
              {busy ? 'Saving…' : day.update?.status === 'posted' ? 'Save changes' : 'Post update'}
            </button>
            <button
              type="button"
              className="btn-secondary min-h-11"
              disabled={busy || day.update?.status === 'leave'}
              onClick={() => void save('leave')}
            >
              <Palmtree size={15} aria-hidden="true" /> On leave {dayWord}
            </button>
            {writing && (
              <button type="button" className="btn-ghost min-h-11" onClick={() => setWriting(false)}>
                Keep leave
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}

function Message({ message }: { message: { kind: 'error' | 'saved'; text: string } }) {
  return (
    <p
      role={message.kind === 'error' ? 'alert' : 'status'}
      className="mt-3 rounded-xl border px-3 py-2 text-sm font-semibold"
    >
      {message.text}
    </p>
  )
}

function StatusChip({ update }: { update: DailyUpdate | null }) {
  const base =
    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide'
  if (!update) return <span className={`${base} border-[var(--border)] text-[var(--mute)]`}>Not posted yet</span>
  if (update.status === 'leave')
    return <span className={`${base} border-sky-200 bg-sky-50 text-sky-700`}>On leave</span>
  return <span className={`${base} border-[var(--g5)] bg-[var(--g4)] text-[var(--g1)]`}>Posted · still editable</span>
}
