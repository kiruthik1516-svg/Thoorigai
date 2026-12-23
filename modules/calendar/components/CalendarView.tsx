'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import '../calendar.css'
import { addDaysIso } from '@/lib/dates'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SlidingTabList, tabState } from '@/components/shared/SlidingTabList'
import { sendCalendar } from '../client'
import { blankForm, formFromItem, type EventForm } from '../form'
import { monthLabel, weekLabel } from '../format'
import { isoOf, itemsOn, monthStart, shiftMonth, weekDays, weekStart } from '../grid'
import { buildItems, comingUp, glanceTiles } from '../items'
import { KIND_ORDER, KINDS } from '../kinds'
import { dayStatus } from '../off-days'
import type { CalendarData, CalendarItem, CalendarItemKind, CalendarKind, CalendarPerson } from '../types'
import { AgendaList } from './AgendaList'
import { CalendarSearch } from './CalendarSearch'
import { ComingUp, DayPanel } from './DayPanel'
import { EventDialog } from './EventDialog'
import { GlanceTiles } from './GlanceTiles'
import { KeyboardHints } from './KeyboardHints'
import { KindShape } from './KindShape'
import { MonthGrid } from './MonthGrid'
import type { Slide } from './useSlide'
import { WeekView } from './WeekView'
import { YearGrid } from './YearGrid'

export type CalendarViewMode = 'month' | 'week' | 'agenda' | 'year'

const VIEWS: readonly { id: CalendarViewMode; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'year', label: 'Year' },
]

// What the arrows move by, which is what a screen reader should hear on them.
const STEP_NAME: Record<CalendarViewMode, string> = { month: 'month', week: 'week', agenda: 'month', year: 'year' }

const CARD = 'rounded-2xl border border-[var(--cal-line)] bg-[var(--cal-panel)] shadow-xs'
const ICON_BUTTON =
  'grid size-9 cursor-pointer place-items-center rounded-xl border border-[var(--cal-line)] bg-[var(--cal-card)] text-[var(--text)] hover:bg-[var(--cal-hover)]'

/**
 * Where the focus goes after the page loads the next year's data. Moving the keyboard across New Year loads another
 * year from the server; the grid is replaced, so the new page picks the focus up from here.
 */
let pendingFocus: string | null = null

/**
 * The team calendar. The server hands over one year of data, so moving between months and views is instant;
 * going into another year loads that year. Month, Week, Agenda and Year show the same entries.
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
  // Which way the month or week just moved, so the new one slides in from that side. Null until someone moves.
  const [slide, setSlide] = useState<Slide | null>(null)
  const slides = useRef(0)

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
    if (view === 'month' || view === 'week') {
      const periodOf = (day: string) => (view === 'week' ? weekStart(day) : day.slice(0, 7))
      const before = periodOf(date)
      const after = periodOf(next)
      setSlide(before === after ? null : { dir: after > before ? 'next' : 'prev', id: (slides.current += 1) })
    }
    setDate(next)
  }

  const go = (step: number) => {
    if (view === 'year') return moveTo(shiftMonth(date, 12 * step))
    if (view === 'week') return moveTo(addDaysIso(date, 7 * step))
    const first = shiftMonth(monthStart(date), step)
    moveTo(today.startsWith(first.slice(0, 7)) ? today : first)
  }

  const pickMonth = (month: number) => {
    const first = isoOf(year, month, 1)
    setView('month')
    setSlide(null)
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

  const shown = view === 'year' ? date.slice(0, 4) : view === 'week' ? weekLabel(date) : monthLabel(date)
  const monthKey = date.slice(0, 7)
  const week = weekDays(date)
  // The count on a layer button is for what is on screen: the month, or the week on the week view.
  const countOf = (kind: CalendarItemKind) =>
    items.filter((item) =>
      item.kind !== kind
        ? false
        : view === 'week'
          ? item.start <= week[6] && item.end >= week[0]
          : item.start.slice(0, 7) <= monthKey && item.end.slice(0, 7) >= monthKey,
    ).length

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
    // On a wide screen (1280 and up) the page is exactly as tall as the area under the top bar, so the month, the
    // tiles and the side panel are all in view with no scrolling. On narrower or very short screens it scrolls as usual.
    <div className="cal-root flex w-full min-w-0 max-w-[1400px] flex-col gap-4 pb-10 xl:h-full xl:min-h-[34rem] xl:gap-3 xl:pb-0">
      <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 2xl:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)_auto] 2xl:gap-x-6">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Calendar</h1>
          <p className="mt-1 text-balance text-sm text-[var(--mute)]">
            Public holidays, closures, leave and events for the whole team.
          </p>
        </div>
        {canEdit && (
          <button type="button" className="btn-primary min-h-11 2xl:order-3" onClick={() => setForm(blankForm(date))}>
            <Plus size={16} aria-hidden="true" /> Add to calendar
          </button>
        )}
        {/* Under the title on most screens; between the title and the button where there is room. */}
        <GlanceTiles tiles={tiles} today={today} className="order-last col-span-full 2xl:order-none 2xl:col-span-1" />
      </header>

      {removeError && (
        <p role="alert" className="shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold">
          {removeError}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-[minmax(0,1fr)] xl:items-stretch">
        <section aria-label="Calendar" className={`${CARD} flex min-h-0 min-w-0 flex-col overflow-hidden`}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 xl:py-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={`Previous ${STEP_NAME[view]}`}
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
                aria-label={`Next ${STEP_NAME[view]}`}
                onClick={() => go(1)}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => moveTo(today)}
                className="ml-1 min-h-9 cursor-pointer rounded-xl border border-[var(--cal-line)] bg-[var(--cal-card)] px-3.5 text-[13px] font-bold text-[var(--text)] hover:bg-[var(--cal-hover)]"
              >
                Today
              </button>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {/* Every entry, even a kind whose layer is off: a search is for finding what is not in front of you. */}
              <CalendarSearch
                items={items}
                today={today}
                year={year}
                buttonClassName={ICON_BUTTON}
                onPick={(day) => moveTo(day, true)}
              />
              <SlidingTabList
                value={view}
                role="group"
                aria-label="Calendar view"
                className="flex items-center rounded-full bg-[var(--cal-canvas)] p-1"
              >
                {(pill) => (
                  <>
                    {VIEWS.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        aria-pressed={view === choice.id}
                        onClick={() => {
                          setView(choice.id)
                          setSlide(null)
                        }}
                        className={`inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-[13px] font-bold sm:px-4 ${tabState(view === choice.id, pill).className}`}
                        style={tabState(view === choice.id, pill).style}
                      >
                        {choice.label}
                      </button>
                    ))}
                  </>
                )}
              </SlidingTabList>
              {/* The keys only matter on the month and the week, and only where there is a keyboard. */}
              {(view === 'month' || view === 'week') && (
                <div className="hidden sm:block">
                  <KeyboardHints view={view} buttonClassName={ICON_BUTTON} />
                </div>
              )}
            </div>
          </div>

          {view !== 'year' && (
            <div
              role="group"
              aria-label="Show on calendar"
              className="flex shrink-0 flex-wrap gap-2 px-3.5 pb-3.5 sm:px-4 xl:pb-3"
            >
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
                      on
                        ? `${style.chip} ${style.ring}`
                        : 'border-[var(--cal-line)] bg-[var(--cal-card)] text-[var(--mute)]'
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
                slide={slide}
              />
              {/* What the grid is described by for a screen reader. People who see it open the shortcuts button above. */}
              <p id="calendar-keys" className="sr-only">
                Keyboard: arrow keys move by day or week, Home and End jump to the ends of the week, Page Up and Page
                Down change month, and Shift with those changes year.
              </p>
            </>
          )}
          {view === 'week' && (
            <>
              <WeekView
                date={date}
                today={today}
                items={visible}
                statusOf={statusOf}
                onSelect={(day) => moveTo(day)}
                onMove={(next) => moveTo(next, true)}
                slide={slide}
              />
              <p id="calendar-keys" className="sr-only">
                Keyboard: arrow keys move by day or week, Home and End jump to the ends of the week, Page Up and Page
                Down change week, and Shift with those changes month.
              </p>
            </>
          )}
          {view === 'agenda' && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <AgendaList date={date} today={today} items={visible} onSelect={(day) => moveTo(day)} />
            </div>
          )}
          {view === 'year' && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <YearGrid
                year={Number(date.slice(0, 4))}
                today={today}
                selected={date}
                rules={data.weeklyOff}
                events={data.events}
                onPickMonth={pickMonth}
              />
            </div>
          )}
        </section>

        {/* If a day has a lot on it, this column scrolls on its own; the page never does. */}
        <aside aria-label="Selected day" className="flex min-w-0 flex-col gap-3 xl:min-h-0 xl:overflow-y-auto">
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
          <ComingUp entries={coming} today={today} />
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
