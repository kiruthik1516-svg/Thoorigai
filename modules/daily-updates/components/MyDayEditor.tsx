'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Palmtree, Sparkles } from 'lucide-react'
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
  'w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--g1)] focus:outline-none'

/** Write or edit your update for today or yesterday (older days are locked). */
export function MyDayEditor({ today, yesterday }: { today: Day; yesterday: Day }) {
  const router = useRouter()
  // Today first; yesterday (still editable) is one tap away.
  const [which, setWhich] = useState<'today' | 'yesterday'>('today')
  const day = which === 'today' ? today : yesterday
  const [form, setForm] = useState(() => initialForm(today))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null)
  const lines = activityLines(day.activity)

  const switchDay = (next: 'today' | 'yesterday') => {
    if (next === which) return
    setWhich(next)
    setForm(initialForm(next === 'today' ? today : yesterday))
    setMessage(null)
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
          <p className="mt-0.5 text-xs text-[var(--mute)]">
            {formatIndiaDate(day.date, { weekday: true })} ·{' '}
            {day.update
              ? day.update.status === 'leave'
                ? 'marked as leave'
                : 'posted; you can still edit it'
              : 'not posted yet'}
          </p>
        </div>
        <div role="group" aria-label="Day" className="inline-flex rounded-full bg-[var(--panel)] p-1">
          {(['today', 'yesterday'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={which === key}
              onClick={() => switchDay(key)}
              className={`min-h-9 rounded-full px-4 text-xs font-bold transition-colors ${
                which === key ? 'bg-[var(--g1)] text-white' : 'text-[var(--mute)] hover:text-[var(--text)]'
              }`}
            >
              {key === 'today' ? today.label : yesterday.label}
              {(key === 'today' ? today : yesterday).update ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </div>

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

        {message && (
          <p role={message.kind === 'error' ? 'alert' : 'status'} className="text-sm font-semibold">
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary min-h-11" disabled={busy || !form.done.trim()}>
            {busy ? 'Saving…' : day.update?.status === 'posted' ? 'Save changes' : 'Post update'}
          </button>
          <button
            type="button"
            className="btn-secondary min-h-11"
            disabled={busy || day.update?.status === 'leave'}
            onClick={() => void save('leave')}
          >
            <Palmtree size={15} aria-hidden="true" /> On leave {which === 'today' ? 'today' : 'that day'}
          </button>
        </div>
      </form>
    </section>
  )
}
