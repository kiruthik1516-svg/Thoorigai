import { addDaysIso } from '@/lib/dates'
import { KIND_ORDER, KINDS } from './kinds'
import { plural } from './format'
import { daysInMonth, isoOf } from './grid'
import { isWeeklyOff, workingDaysBetween } from './off-days'
import type { BatchMarker, CalendarData, CalendarEvent, CalendarItem, DailyLeave, WeeklyOffRule } from './types'

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

function eventDetail(event: CalendarEvent): string {
  const parts: string[] = [KINDS[event.kind].label]
  if (event.halfDay) parts.push('half day')
  if (event.kind === 'holiday' || event.kind === 'closed') {
    if (!event.halfDay) parts.push(event.closesClasses ? 'classes closed' : 'classes run')
  }
  return parts.join(' · ')
}

function fromEvent(event: CalendarEvent): CalendarItem {
  const leave = event.kind === 'leave'
  const person = event.personName ?? 'Team member'
  return {
    key: `event:${event.id}`,
    kind: event.kind,
    title: leave ? `${person} on leave` : event.title,
    chip: leave ? `${firstName(person)} on leave` : event.title,
    start: event.startDate,
    end: event.endDate,
    halfDay: event.halfDay,
    closesClasses: event.closesClasses,
    note: event.note,
    detail: eventDetail(event),
    eventId: event.id,
    userId: event.userId,
  }
}

/**
 * Leave people marked in Daily updates, as bars: consecutive days by one person become one bar, and a weekly off
 * in between (a Sunday) does not break it. A day already covered by a leave entry on the calendar is not drawn twice.
 */
function fromDailyLeave(
  marks: readonly DailyLeave[],
  events: readonly CalendarEvent[],
  rules: readonly WeeklyOffRule[],
): CalendarItem[] {
  const covered = (mark: DailyLeave) =>
    events.some(
      (e) => e.kind === 'leave' && e.userId === mark.userId && e.startDate <= mark.date && mark.date <= e.endDate,
    )
  const sorted = marks
    .filter((mark) => !covered(mark))
    .sort((a, b) => a.userId.localeCompare(b.userId) || a.date.localeCompare(b.date))

  const items: CalendarItem[] = []
  let run: { userId: string; name: string; start: string; end: string } | null = null
  const flush = () => {
    if (!run) return
    items.push({
      key: `daily-leave:${run.userId}:${run.start}`,
      kind: 'leave',
      title: `${run.name} on leave`,
      chip: `${firstName(run.name)} on leave`,
      start: run.start,
      end: run.end,
      halfDay: false,
      closesClasses: false,
      note: '',
      detail: 'Leave · marked in Daily updates',
      eventId: null,
      userId: run.userId,
    })
    run = null
  }
  const continues = (prevEnd: string, date: string) => {
    for (let day = addDaysIso(prevEnd, 1); day < date; day = addDaysIso(day, 1)) {
      if (!isWeeklyOff(day, rules)) return false
    }
    return date > prevEnd
  }
  for (const mark of sorted) {
    if (run && run.userId === mark.userId && continues(run.end, mark.date)) {
      run.end = mark.date
      continue
    }
    flush()
    run = { userId: mark.userId, name: mark.personName, start: mark.date, end: mark.date }
  }
  flush()
  return items
}

function fromBatch(batch: BatchMarker): CalendarItem {
  const starts = batch.kind === 'start'
  const size = plural(batch.students, 'student')
  return {
    key: `batch:${batch.kind}:${batch.date}:${batch.course}:${batch.batch ?? ''}`,
    kind: 'batch',
    title: `${batch.course} ${starts ? 'starts' : 'ends'}`,
    chip: `${batch.course} ${starts ? 'starts' : 'ends'}`,
    start: batch.date,
    end: batch.date,
    halfDay: false,
    closesClasses: false,
    note: '',
    detail: `Batch ${starts ? 'starts' : 'ends'} · ${size}${batch.batch ? ` · ${batch.batch}` : ''}`,
    eventId: null,
    userId: null,
  }
}

/** Everything the views draw, from what get_calendar returned. */
export function buildItems(data: CalendarData): CalendarItem[] {
  return [
    ...data.events.map(fromEvent),
    ...fromDailyLeave(data.leave, data.events, data.weeklyOff),
    ...data.batches.map(fromBatch),
  ]
}

/** Items of one kind covering a date. */
export const itemsOfKindOn = (items: readonly CalendarItem[], kind: CalendarItem['kind'], date: string) =>
  items.filter((item) => item.kind === kind && item.start <= date && date <= item.end)

export type GlanceTile =
  | { id: 'next-holiday'; title: string | null; date: string | null }
  | { id: 'out-today'; names: string[] }
  | { id: 'working-days'; left: number }

/** The three tiles above the calendar. */
export function glanceTiles(data: CalendarData, items: readonly CalendarItem[], today: string): GlanceTile[] {
  const upcoming = data.events
    .filter(
      (event) => (event.kind === 'holiday' || event.kind === 'closed') && !event.halfDay && event.endDate >= today,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const lastDay = isoOf(year, month, daysInMonth(year, month))
  return [
    {
      id: 'next-holiday',
      title: upcoming?.title ?? null,
      date: upcoming ? (upcoming.startDate < today ? today : upcoming.startDate) : null,
    },
    {
      id: 'out-today',
      names: itemsOfKindOn(items, 'leave', today).map((item) => item.title.replace(/ on leave$/, '')),
    },
    { id: 'working-days', left: workingDaysBetween(today, lastDay, data.weeklyOff, data.events) },
  ]
}

/** The next few things from today on, soonest first, for the "Coming up" list. */
export function comingUp(items: readonly CalendarItem[], today: string, limit = 6): CalendarItem[] {
  const rank = (kind: CalendarItem['kind']) => KIND_ORDER.indexOf(kind)
  return items
    .filter((item) => item.end >= today)
    .sort(
      (a, b) =>
        (a.start < today ? today : a.start).localeCompare(b.start < today ? today : b.start) ||
        rank(a.kind) - rank(b.kind) ||
        a.title.localeCompare(b.title),
    )
    .slice(0, limit)
}
