import { addDaysIso } from '@/lib/dates'
import { KIND_ORDER, KINDS } from './kinds'
import { plural, rangeText } from './format'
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

/** What a bar in a month cell says: a short word for the kind, then a concise name. The tooltip has everything. */
export type ChipParts = { prefix: string; name: string; tooltip: string }

/** A course name without the word that every course carries ("Professional Course" reads "Professional"). */
const conciseCourse = (name: string) =>
  name.replace(/\s+(course|batch|program|programme|training)$/i, '').trim() || name

/**
 * The words on a month-cell bar. A bar is narrow, so it carries a prefix that says what kind of entry it is and
 * a short name instead of the whole title cut off mid-word; the tooltip carries the full title, what it is and when.
 */
export function chipParts(item: CalendarItem): ChipParts {
  const when = rangeText(item)
  switch (item.kind) {
    case 'leave': {
      const person = item.title.replace(/ on leave$/, '')
      return {
        prefix: 'Leave',
        name: firstName(person),
        tooltip: [`${person} on leave`, when].filter(Boolean).join(' · '),
      }
    }
    case 'batch': {
      const starts = item.key.startsWith('batch:start:')
      const course = item.title.replace(/ (starts|ends)$/, '')
      const detail = item.detail.replace(/^Batch (starts|ends) · /, '')
      return {
        prefix: starts ? 'Starts' : 'Ends',
        name: conciseCourse(course),
        tooltip: [item.title, detail].filter(Boolean).join(' · '),
      }
    }
    default: {
      const tooltip = [item.title, item.detail, when].filter(Boolean).join(' · ')
      if (item.kind === 'closed') {
        // "Office closed for maintenance" reads "Closed · maintenance" once the prefix says it is closed.
        const name = item.title.replace(/^office closed( for)?\s+/i, '').trim()
        return { prefix: item.halfDay ? 'Half day' : 'Closed', name: name || item.title, tooltip }
      }
      return {
        prefix: item.halfDay ? 'Half day' : item.kind === 'holiday' ? 'Holiday' : 'Event',
        name: item.title,
        tooltip,
      }
    }
  }
}

/** One line of "Coming up": an entry, and how many identical ones fall on the same day (two batches of one course). */
export type ComingUpEntry = { item: CalendarItem; count: number }

/**
 * The next few things from today on, soonest first, for the "Coming up" list. Entries that are the same thing on the
 * same day (the same course's batches starting or ending together) are one line with a count, so a list of six shows
 * six different things.
 */
export function comingUp(items: readonly CalendarItem[], today: string, limit = 6): ComingUpEntry[] {
  const rank = (kind: CalendarItem['kind']) => KIND_ORDER.indexOf(kind)
  const from = (item: CalendarItem) => (item.start < today ? today : item.start)
  const grouped = new Map<string, ComingUpEntry>()
  for (const item of items.filter((candidate) => candidate.end >= today)) {
    const key = `${item.kind}|${item.title}|${from(item)}|${item.end}`
    const found = grouped.get(key)
    if (found) found.count += 1
    else grouped.set(key, { item, count: 1 })
  }
  return [...grouped.values()]
    .sort(
      (a, b) =>
        from(a.item).localeCompare(from(b.item)) ||
        rank(a.item.kind) - rank(b.item.kind) ||
        a.item.title.localeCompare(b.item.title),
    )
    .slice(0, limit)
}
