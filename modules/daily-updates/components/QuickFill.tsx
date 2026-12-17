'use client'

import { useState } from 'react'
import { Check, ChevronDown, Copy, Zap } from 'lucide-react'
import { formatIndiaDate } from '@/lib/dates'
import {
  ACTIVITIES,
  SESSIONS,
  activityChoices,
  addItems,
  doneFromPlan,
  ownItems,
  previousUpdate,
  removeItems,
  textItems,
  usualItems,
  type Activity,
  type Choice,
  type Session,
} from '../quickfill'
import type { DailyUpdate } from '../types'
import { GlideHighlight } from '@/components/shared/GlideHighlight'

/** Fill "What I did" by tapping: last time's work, the plan made then, your usual lines, or a standard activity. */
export function QuickFill({
  date,
  done,
  history,
  courses,
  onChange,
}: {
  date: string
  done: string
  history: DailyUpdate[]
  courses: string[]
  onChange: (done: string) => void
}) {
  const [session, setSession] = useState<Session>('Morning')
  const [open, setOpen] = useState<string | null>(null)
  const present = new Set(textItems(done))
  const last = previousUpdate(history, date)
  const lastItems = last ? ownItems(last) : []
  const planned = last ? textItems(last.nextPlan) : []
  const usual = usualItems(history)

  const toggle = (item: string) => onChange(present.has(item) ? removeItems(done, [item]) : addItems(done, [item]))
  const line = (choice: { done: string }) => `${session}: ${choice.done}`

  const pick = (activity: Activity, choice: Choice) => {
    const item = line(choice)
    // One call count for each part of the day: picking another replaces it.
    const others = activity.options === 'calls' ? activityChoices(activity, courses).map(line) : []
    onChange(present.has(item) ? removeItems(done, [item]) : addItems(removeItems(done, others), [item]))
  }

  const openActivity = ACTIVITIES.find((a) => a.label === open)

  return (
    <div
      role="group"
      aria-label="Quick fill"
      className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-heading)]">
          <Zap size={15} aria-hidden="true" /> Tap to fill, no typing needed
        </p>
        {last && lastItems.length > 0 && (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--g1)] bg-[var(--card)] px-4 text-xs font-bold text-[var(--text-heading)] cursor-pointer"
            onClick={() => onChange(addItems(done, lastItems))}
          >
            <Copy size={13} aria-hidden="true" />
            Same as {formatIndiaDate(last.workDate, { weekday: true }).replace(/ \d{4}$/, '')}
          </button>
        )}
      </div>

      {planned.length > 0 && (
        <Row title="You planned">
          {planned.map((item) => {
            const asDone = doneFromPlan(item, session)
            return (
              <Chip key={item} pressed={present.has(asDone)} onClick={() => toggle(asDone)}>
                {item}
              </Chip>
            )
          })}
        </Row>
      )}

      {usual.length > 0 && (
        <Row title="Your usual">
          {usual.map((item) => (
            <Chip key={item} pressed={present.has(item)} onClick={() => toggle(item)}>
              {item}
            </Chip>
          ))}
        </Row>
      )}

      <div
        role="group"
        aria-label="Part of the day"
        className="glide glide-solid inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-1"
      >
        <GlideHighlight />
        {SESSIONS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={session === name}
            onClick={() => setSession(name)}
            className="min-h-9 rounded-full px-3.5 text-xs font-bold cursor-pointer text-[var(--mute)] hover:text-[var(--text)]"
          >
            {name}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {ACTIVITIES.map((activity) => {
          if (!activity.options) {
            const item = line(activity)
            return (
              <Chip key={activity.label} pressed={present.has(item)} onClick={() => toggle(item)}>
                {activity.label}
              </Chip>
            )
          }
          const chosen = activityChoices(activity, courses).some((choice) => present.has(line(choice)))
          const expanded = open === activity.label
          return (
            <button
              key={activity.label}
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : activity.label)}
              className={chipClass(chosen)}
            >
              {chosen && <Check size={13} aria-hidden="true" />}
              {activity.label}
              <ChevronDown size={13} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
            </button>
          )
        })}
      </div>

      {openActivity && (
        <Row title={openActivity.options === 'course' ? 'Which class?' : 'How many calls?'}>
          {activityChoices(openActivity, courses).map((choice) => (
            <Chip key={choice.label} pressed={present.has(line(choice))} onClick={() => pick(openActivity, choice)}>
              {choice.label}
            </Chip>
          ))}
        </Row>
      )}
    </div>
  )
}

/** The same activities for tomorrow. */
export function PlanChips({ plan, onChange }: { plan: string; onChange: (plan: string) => void }) {
  const present = new Set(textItems(plan))
  return (
    <div role="group" aria-label="Quick plan" className="mt-2.5 flex flex-wrap gap-1.5">
      {ACTIVITIES.map((activity) => (
        <Chip
          key={activity.label}
          pressed={present.has(activity.plan)}
          onClick={() =>
            onChange(present.has(activity.plan) ? removeItems(plan, [activity.plan]) : addItems(plan, [activity.plan]))
          }
        >
          {activity.label}
        </Chip>
      ))}
    </div>
  )
}

const chipClass = (pressed: boolean) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1 text-left text-xs font-semibold transition-colors cursor-pointer ${
    pressed
      ? 'border-[var(--g1)] bg-[var(--g1)] text-white'
      : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:border-[var(--g5)]'
  }`

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={chipClass(pressed)}>
      {pressed && <Check size={13} aria-hidden="true" />}
      {children}
    </button>
  )
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-[var(--mute)]">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
