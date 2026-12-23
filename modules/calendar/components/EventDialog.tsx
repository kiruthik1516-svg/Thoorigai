'use client'

import { useId, useRef, useState } from 'react'
import { CalendarPlus, Info, Sparkles } from 'lucide-react'
import { useDialog } from '@/lib/hooks/useDialog'
import { ModalFrame } from '@/components/shared/ModalFrame'
import { sendCalendar } from '../client'
import { effectsOf, formProblem, headsUp, holidayDate, isDayOffKind, toInput, type EventForm } from '../form'
import { shortDay } from '../format'
import { FIXED_DATE_HOLIDAYS, KIND_ORDER, KINDS, MOVING_HOLIDAY_NAMES } from '../kinds'
import type { CalendarItem, CalendarKind, CalendarPerson, WeeklyOffRule } from '../types'
import { KindShape } from './KindShape'

const FIELD =
  'mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--g1)] focus:outline-none focus:ring-2 focus:ring-[var(--g4)]'
const LABEL = 'text-[13px] font-bold text-[var(--text-heading)]'
const CHOICE =
  'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-[13px] font-bold transition-colors'

const FORM_KINDS = KIND_ORDER.filter((kind): kind is CalendarKind => kind !== 'batch')

/** Add to the calendar, or change an entry: a holiday, a closure, someone's leave or an event. */
export function EventDialog({
  initial,
  items,
  rules,
  people,
  today,
  viewedYear,
  onClose,
  onSaved,
}: {
  initial: EventForm
  /** Everything loaded, for the heads-up warnings. */
  items: CalendarItem[]
  rules: readonly WeeklyOffRule[]
  people: CalendarPerson[]
  today: string
  viewedYear: number
  onClose: () => void
  onSaved: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, dialogRef)
  const ids = useId()
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const patch = (changes: Partial<EventForm>) => setForm((current) => ({ ...current, ...changes }))

  const editing = form.id !== null
  const dayOff = isDayOffKind(form.kind)
  const personName = people.find((person) => person.userId === form.userId)?.name ?? ''
  const problem = formProblem(form)
  const warnings = headsUp(form, items, rules, personName)
  const effects = effectsOf(form, personName)

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (problem || busy) return
    setBusy(true)
    setError('')
    const input = toInput(form)
    const failure = editing
      ? await sendCalendar('PUT', { ...input, id: form.id }, 'Could not save the change.')
      : await sendCalendar('POST', { ...input, id: undefined }, 'Could not add it to the calendar.')
    setBusy(false)
    if (failure) {
      setError(failure)
      return
    }
    onSaved()
  }

  return (
    <ModalFrame
      dialogRef={dialogRef}
      ariaLabel={editing ? 'Edit calendar entry' : 'Add to calendar'}
      title={editing ? 'Edit calendar entry' : 'Add to calendar'}
      icon={<CalendarPlus size={18} />}
      onClose={onClose}
      closeDisabled={busy}
      maxWidth="max-w-xl"
    >
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <fieldset className="min-w-0 border-0 p-0">
            <legend className={LABEL}>What is it?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {FORM_KINDS.map((kind) => {
                const style = KINDS[kind]
                const on = form.kind === kind
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() => patch({ kind })}
                    className={`${CHOICE} ${on ? `${style.chip} ${style.ring} border-2` : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)]'}`}
                  >
                    <KindShape kind={kind} />
                    {style.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {dayOff && !editing && (
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--mute)]">
                <Sparkles size={13} aria-hidden="true" /> Tap to fill
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {FIXED_DATE_HOLIDAYS.map((day) => {
                  const date = holidayDate(day.month, day.day, viewedYear, today)
                  return (
                    <button
                      key={day.title}
                      type="button"
                      onClick={() => patch({ kind: 'holiday', title: day.title, startDate: date, endDate: '' })}
                      className={`${CHOICE} border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--g4)]`}
                    >
                      {day.title}
                      <span className="text-xs font-medium text-[var(--mute)]">{shortDay(date)}</span>
                    </button>
                  )
                })}
                {MOVING_HOLIDAY_NAMES.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => patch({ kind: 'holiday', title: name })}
                    className={`${CHOICE} border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--g4)]`}
                  >
                    {name}
                    <span className="text-xs font-medium text-[var(--mute)]">date varies</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[var(--mute)]">
                Dates that move every year, like Pongal and Deepavali, fill the name only. Check the date against the
                government list.
              </p>
            </div>
          )}

          {form.kind === 'leave' ? (
            <div>
              <label htmlFor={`${ids}-who`} className={LABEL}>
                Who is on leave?
              </label>
              <select
                id={`${ids}-who`}
                value={form.userId}
                onChange={(event) => patch({ userId: event.target.value })}
                className={FIELD}
              >
                <option value="">Choose a person</option>
                {people.map((person) => (
                  <option key={person.userId} value={person.userId}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor={`${ids}-title`} className={LABEL}>
                Name
              </label>
              <input
                id={`${ids}-title`}
                type="text"
                value={form.title}
                maxLength={80}
                onChange={(event) => patch({ title: event.target.value })}
                placeholder={
                  dayOff
                    ? form.kind === 'holiday'
                      ? 'e.g. Republic Day'
                      : 'e.g. Annual maintenance'
                    : 'e.g. Year-end review'
                }
                className={FIELD}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${ids}-from`} className={LABEL}>
                From
              </label>
              <input
                id={`${ids}-from`}
                type="date"
                value={form.startDate}
                min="2020-01-01"
                max="2100-12-31"
                onChange={(event) => patch({ startDate: event.target.value })}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor={`${ids}-to`} className={LABEL}>
                To <span className="font-medium text-[var(--mute)]">(blank for one day)</span>
              </label>
              <input
                id={`${ids}-to`}
                type="date"
                value={form.endDate}
                min={form.startDate || '2020-01-01'}
                max="2100-12-31"
                onChange={(event) => patch({ endDate: event.target.value })}
                className={FIELD}
              />
            </div>
          </div>

          {dayOff && (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-bold text-[var(--text-heading)]">
                <input
                  type="checkbox"
                  checked={form.halfDay}
                  onChange={(event) => patch({ halfDay: event.target.checked })}
                  className="size-4 accent-[var(--g1)]"
                />
                <span>
                  Half day only <span className="font-medium text-[var(--mute)]">(still a working day)</span>
                </span>
              </label>
              {!form.halfDay && (
                <fieldset className="min-w-0 border-0 p-0">
                  <legend className={LABEL}>Student classes</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        [true, 'No classes', 'Marked as closed for students'],
                        [false, 'Classes run as usual', 'Only the team is off'],
                      ] as const
                    ).map(([closes, label, sub]) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={form.closesClasses === closes}
                        onClick={() => patch({ closesClasses: closes })}
                        className={`flex cursor-pointer flex-col items-start rounded-xl border px-3.5 py-2.5 text-left ${
                          form.closesClasses === closes
                            ? 'border-2 border-[var(--g1)] bg-[var(--g4)]'
                            : 'border-[var(--border)] bg-[var(--card)]'
                        }`}
                      >
                        <span className="text-[13.5px] font-bold text-[var(--text-heading)]">{label}</span>
                        <span className="text-xs text-[var(--mute)]">{sub}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          )}

          <div>
            <label htmlFor={`${ids}-note`} className={LABEL}>
              Note <span className="font-medium text-[var(--mute)]">(optional)</span>
            </label>
            <textarea
              id={`${ids}-note`}
              rows={2}
              maxLength={500}
              value={form.note}
              onChange={(event) => patch({ note: event.target.value })}
              placeholder={
                form.kind === 'leave'
                  ? 'Seen only by admins, moderators and the person'
                  : 'Shown to the team on this day'
              }
              className={FIELD}
            />
          </div>

          {warnings.length > 0 && (
            <section
              aria-label="Heads-up"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900"
            >
              <h3 className="text-[13px] font-extrabold">Heads-up</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px]">
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-label="What this changes"
            className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-3.5"
          >
            <h3 className="flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--text-heading)]">
              <Info size={14} aria-hidden="true" /> What this changes
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-[var(--text)]">
              {effects.map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
            </ul>
          </section>

          {error && (
            <p role="alert" className="rounded-xl border px-3 py-2 text-sm font-semibold">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3.5 sm:px-6">
          <p className="min-w-0 flex-1 text-xs text-[var(--mute)]">{problem ?? ''}</p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost min-h-11" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn-primary min-h-11 min-w-28" disabled={busy || problem !== null}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Add'}
            </button>
          </div>
        </div>
      </form>
    </ModalFrame>
  )
}
