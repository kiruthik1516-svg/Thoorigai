'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SlidingTabList, tabState } from '@/components/shared/SlidingTabList'
import { sendCalendar } from '../client'
import { blankForm, formFromItem, type EventForm } from '../form'
import { monthLabel } from '../format'
import { isoOf, itemsOn, monthStart, shiftMonth } from '../grid'
import { buildItems, comingUp, glanceTiles } from '../items'
import { KIND_ORDER, KINDS } from '../kinds'
import { dayStatus } from '../off-days'
import type { CalendarData, CalendarItem, CalendarItemKind, CalendarKind, CalendarPerson } from '../types'
import { AgendaList } from './AgendaList'
import { ComingUp, DayPanel } from './DayPanel'
import { EventDialog } from './EventDialog'
import { GlanceTiles } from './GlanceTiles'
import { KindShape } from './KindShape'
import { MonthGrid } from './MonthGrid'
import { YearGrid } from './YearGrid'

export type CalendarViewMode = 'month' | 'agenda' | 'year'

const VIEWS: readonly { id: CalendarViewMode; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'year', label: 'Year' },
]

const CARD = 'rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-xs'
const ICON_BUTTON =
  'grid size-9 cursor-pointer place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--g4)]'

/**
 * Where the focus goes after the page loads the next year's data. Moving the keyboard across New Year loads another
 * year from the server; the grid is replaced, so the new page picks the focus up from here.
 */
let pendingFocus: string | null = null

/**
 * The team calendar. The server hands over one year of data, so moving between months and views is instant;
 * going into another year loads that year. Month, Agenda and Year show the same entries.
 */
export function CalendarView({
  data,
  year,
  today,
  initialDate,
  initialView,
  canEdit,
  isManager,
  people,
}: {
  data: CalendarData
  /** The year the data covers (a few days either side). */
  year: number
  today: string
  initialDate: string
  initialView: CalendarViewMode
  /** Admins and moderators add, change and delete entries. */
  canEdit: boolean
  /** Admins and moderators read everyone's daily updates. */
  isManager: boolean
  people: CalendarPerson[]
}) {
  const router = useRouter()
  const [date, setDate] = useState(initialDate)
  const [view, setView] = useState<CalendarViewMode>(initialView)
  const [layers, setLayers] = useState<Record<CalendarItemKind, boolean>>({
    holiday: true,
    closed: true,
    leave: true,
    event: true,
    batch: true,
  })
  const [form, setForm] = useState<EventForm | null>(null)
  const [removing, setRemoving] = useState<CalendarItem | null>(null)
  const [removeError, setRemoveError] = useState('')
  const focusRequest = useRef<string | null>(null)

  const items = useMemo(() => buildItems(data), [data])
  const visible = useMemo(() => items.filter((item) => layers[item.kind]), [items, layers])
  const tiles = useMemo(() => glanceTiles(data, items, today), [data, items, today])
  const coming = useMemo(() => comingUp(items, today), [items, today])
  const statusOf = (day: string) => dayStatus(day, data.weeklyOff, data.events)

  // Hand the focus to the day the keyboard moved to, once it has been drawn.
  useEffect(() => {
    const target = focusRequest.current ?? pendingFocus
    if (!target) return
    focusRequest.current = null
    pendingFocus = null
    document.querySelector<HTMLElement>(`[data-date="${target}"]`)?.focus()
  })

  const moveTo = (next: string, focus = false) => {
    if (next < '2020-01-01' || next > '2100-12-31') return
    if (Number(next.slice(0, 4)) !== year) {
      pendingFocus = focus ? next : null
      router.push(`/calendar?date=${next}&view=${view}`, { scroll: false })
      return
    }
    focusRequest.current = focus ? next : null
    setDate(next)
  }

  const go = (step: number) => {
    if (view === 'year') return moveTo(shiftMonth(date, 12 * step))
    const first = shiftMonth(monthStart(date), step)
    moveTo(today.startsWith(first.slice(0, 7)) ? today : first)
  }

  const pickMonth = (month: number) => {
    const first = isoOf(year, month, 1)
    setView('month')
    moveTo(today.startsWith(first.slice(0, 7)) ? today : first)
  }

  const toggleLayer = (kind: CalendarItemKind) => setLayers((current) => ({ ...current, [kind]: !current[kind] }))

  const status = statusOf(date)
  const dayItems = itemsOn(date, items)
  const updatesHref =
    status.state === 'working' || status.state === 'half-day'
      ? isManager
        ? date <= today
          ? `/daily-updates?view=team&date=${date}`
          : null
        : date === today
          ? '/daily-updates'
          : null
      : null

  const shown = view === 'year' ? date.slice(0, 4) : monthLabel(date)
  const monthKey = date.slice(0, 7)
  const countOf = (kind: CalendarItemKind) =>
    items.filter((item) => item.kind === kind && item.start.slice(0, 7) <= monthKey && item.end.slice(0, 7) >= monthKey)
      .length

  const confirmRemove = async () => {
    if (!removing?.eventId) return
    const failure = await sendCalendar('DELETE', undefined, 'Could not remove it.', `?id=${removing.eventId}`)
    if (failure) {
      setRemoveError(failure)
    } else {
      setRemoveError('')
      router.refresh()
    }
    setRemoving(null)
  }

  return (
    <div className="w-full min-w-0 max-w-[1400px] space-y-5 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Calendar</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            Public holidays, closures, leave and events for the whole team.
          </p>
          <p className="mt-0.5 text-xs text-[var(--mute)]">
            For now this is a reference: reminders, attendance and batch end dates do not follow it yet.
          </p>
        </div>
        {canEdit && (
          <button type="button" className="btn-primary min-h-11" onClick={() => setForm(blankForm(date))}>
            <Plus size={16} aria-hidden="true" /> Add to calendar
          </button>
        )}
      </header>

      <GlanceTiles tiles={tiles} today={today} />

      {removeError && (
        <p role="alert" className="rounded-xl border px-3 py-2 text-sm font-semibold">
          {removeError}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Calendar" className={`${CARD} min-w-0 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={view === 'year' ? 'Previous year' : 'Previous month'}
                onClick={() => go(-1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <h2 aria-live="polite" className="min-w-36 text-center text-lg font-extrabold text-[var(--text-heading)]">
                {shown}
              </h2>
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={view === 'year' ? 'Next year' : 'Next month'}
                onClick={() => go(1)}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => moveTo(today)}
                className="ml-1 min-h-9 cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-[13px] font-bold text-[var(--text)] hover:bg-[var(--g4)]"
              >
                Today
              </button>
            </div>
            <SlidingTabList
              value={view}
              role="group"
              aria-label="Calendar view"
              className="flex items-center rounded-full bg-[var(--panel)] p-1"
            >
              {(pill) => (
                <>
                  {VIEWS.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      aria-pressed={view === choice.id}
                      onClick={() => setView(choice.id)}
                      className={`inline-flex min-h-9 cursor-pointer items-center rounded-full px-4 text-[13px] font-bold ${tabState(view === choice.id, pill).className}`}
                      style={tabState(view === choice.id, pill).style}
                    >
                      {choice.label}
                    </button>
                  ))}
                </>
              )}
            </SlidingTabList>
          </div>

          {view !== 'year' && (
            <div role="group" aria-label="Show on calendar" className="flex flex-wrap gap-2 px-3.5 pb-3.5 sm:px-4">
              {KIND_ORDER.map((kind) => {
                const style = KINDS[kind]
                const on = layers[kind]
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleLayer(kind)}
                    className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${
                      on ? `${style.chip} ${style.ring}` : 'border-[var(--border)] bg-[var(--card)] text-[var(--mute)]'
                    }`}
                  >
                    <KindShape kind={kind} dotClass={on ? undefined : 'bg-slate-400'} />
                    {style.label} <span className="font-semibold opacity-80">{countOf(kind)}</span>
                  </button>
                )
              })}
            </div>
          )}

          {view === 'month' && (
            <>
              <MonthGrid
                date={date}
                today={today}
                items={visible}
                statusOf={statusOf}
                onSelect={(day) => moveTo(day)}
                onMove={(next) => moveTo(next, true)}
              />
              <p className="hidden border-t border-[var(--border)] px-4 py-2.5 text-xs text-[var(--mute)] sm:block">
                Keyboard: arrow keys move by day or week, Home and End jump to the ends of the week, Page Up and Page
                Down change month, and Shift with those changes year.
              </p>
            </>
          )}
          {view === 'agenda' && (
            <AgendaList date={date} today={today} items={visible} onSelect={(day) => moveTo(day)} />
          )}
          {view === 'year' && (
            <YearGrid
              year={Number(date.slice(0, 4))}
              today={today}
              selected={date}
              rules={data.weeklyOff}
              events={data.events}
              onPickMonth={pickMonth}
            />
          )}
        </section>

        <aside aria-label="Selected day" className="flex min-w-0 flex-col gap-4">
          <DayPanel
            date={date}
            today={today}
            items={dayItems}
            status={status}
            canEdit={canEdit}
            updatesHref={updatesHref}
            onAdd={() => setForm(blankForm(date))}
            onEdit={(item) => setForm(formFromItem(item as CalendarItem & { kind: CalendarKind }))}
            onDelete={(item) => setRemoving(item)}
          />
          <ComingUp items={coming} today={today} />
        </aside>
      </div>

      {form && (
        <EventDialog
          initial={form}
          items={items}
          rules={data.weeklyOff}
          people={people}
          today={today}
          viewedYear={year}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            router.refresh()
          }}
        />
      )}

      <ConfirmDialog
        isOpen={removing !== null}
        destructive
        title={removing ? `Remove “${removing.title}”?` : 'Remove entry?'}
        description="It disappears from the calendar for everyone. This cannot be undone."
        confirmText="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  )
}
