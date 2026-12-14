'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Palmtree, Plus, Sparkles } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import { activityDraft, activityLines } from '../draft'
import type { DailyActivity, DailyUpdate, DailyUpdateStatus } from '../types'
import { PlanChips, QuickFill } from './QuickFill'
import { postJson } from './UpdateCard'
import { CARD } from './styles'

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
  'mt-2.5 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-3 text-sm text-[var(--text)] focus:border-[var(--g1)] focus:outline-none focus:ring-2 focus:ring-[var(--g4)]'

/** Write or edit your update for today or yesterday (older days are locked). */
export function MyDayEditor({
  today,
  yesterday,
  history = [],
  courses = [],
}: {
  today: Day
  yesterday: Day
  /** Your earlier updates, for "same as last time" and your usual lines. */
  history?: DailyUpdate[]
  courses?: string[]
}) {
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
    <section aria-labelledby="my-day-heading" className={`${CARD} min-w-0 overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4 sm:px-5">
        <div>
          <h2 id="my-day-heading" className="text-lg font-extrabold text-[var(--text-heading)]">
            Your update
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--mute)]">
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
        <form onSubmit={submit} className="space-y-4 p-4 sm:p-5">
          {lines.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-heading)]">
                  <Sparkles size={14} aria-hidden="true" /> From the app on this day
                </p>
                {day.update && (
                  <button
                    type="button"
                    className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--text-heading)] cursor-pointer"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        done: `${f.done.trimEnd()}\n${activityDraft(day.activity)}`.trimStart(),
                      }))
                    }
                  >
                    <Plus size={13} aria-hidden="true" /> Add these to “What I did”
                  </button>
                )}
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {lines.map((line) => (
                  <li
                    key={line}
                    className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-medium text-[var(--text)]"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <QuickFill
            key={day.date}
            date={day.date}
            done={form.done}
            history={history}
            courses={courses}
            onChange={(done) => setForm((f) => ({ ...f, done }))}
          />

          <div>
            <FieldLabel htmlFor="update-done" icon={<Check size={15} />} tone="bg-emerald-50 text-emerald-700">
              What I did <span aria-hidden="true">*</span>
            </FieldLabel>
            <p id="update-done-hint" className="mt-1 text-xs text-[var(--mute)]">
              Filled in as you tap above. Edit it, or add anything else.
            </p>
            <textarea
              id="update-done"
              aria-describedby="update-done-hint"
              value={form.done}
              onChange={(e) => setForm((f) => ({ ...f, done: e.target.value }))}
              maxLength={4000}
              rows={5}
              className={fieldClass}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <FieldLabel htmlFor="update-next" icon={<ArrowRight size={15} />} tone="bg-sky-50 text-sky-700">
                Plan for tomorrow
              </FieldLabel>
              <PlanChips plan={form.nextPlan} onChange={(nextPlan) => setForm((f) => ({ ...f, nextPlan }))} />
              <textarea
                id="update-next"
                value={form.nextPlan}
                onChange={(e) => setForm((f) => ({ ...f, nextPlan: e.target.value }))}
                maxLength={2000}
                rows={3}
                className={fieldClass}
                placeholder="What you will pick up next"
              />
            </div>
            <div>
              <FieldLabel
                htmlFor="update-blockers"
                icon={<AlertTriangle size={15} />}
                tone="bg-amber-50 text-amber-700"
              >
                Blockers / help needed
              </FieldLabel>
              <textarea
                id="update-blockers"
                value={form.blockers}
                onChange={(e) => setForm((f) => ({ ...f, blockers: e.target.value }))}
                maxLength={2000}
                rows={3}
                className={fieldClass}
                placeholder="Anything a manager should know or help with"
              />
            </div>
          </div>

          {message && <Message message={message} />}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="flex flex-wrap items-center gap-2">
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
            <button type="submit" className="btn-primary min-h-11 min-w-40" disabled={busy || !form.done.trim()}>
              {busy ? 'Saving…' : day.update?.status === 'posted' ? 'Save changes' : 'Post update'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function FieldLabel({
  htmlFor,
  icon,
  tone,
  children,
}: {
  htmlFor: string
  icon: React.ReactNode
  tone: string
  children: React.ReactNode
}) {
  return (
    <label htmlFor={htmlFor} className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
      <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-lg ${tone}`}>
        {icon}
      </span>
      <span>{children}</span>
    </label>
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
  return <span className={`${base} border-emerald-200 bg-emerald-50 text-emerald-700`}>Posted · still editable</span>
}
