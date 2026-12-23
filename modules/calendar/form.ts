import { shortDay, WEEKDAY_FULL } from './format'
import { isoOf } from './grid'
import { isoWeekday, isWeeklyOff } from './off-days'
import type { CalendarEventInput, CalendarItem, CalendarKind, WeeklyOffRule } from './types'

/** What the form holds while someone fills it in. */
export type EventForm = {
  id: string | null
  kind: CalendarKind
  title: string
  startDate: string
  /** Empty for a single day. */
  endDate: string
  halfDay: boolean
  closesClasses: boolean
  userId: string
  note: string
}

export function blankForm(date: string, kind: CalendarKind = 'holiday'): EventForm {
  return {
    id: null,
    kind,
    title: '',
    startDate: date,
    endDate: '',
    halfDay: false,
    closesClasses: true,
    userId: '',
    note: '',
  }
}

/** The form for changing an entry that already exists. */
export function formFromItem(item: CalendarItem & { kind: CalendarKind }): EventForm {
  return {
    id: item.eventId,
    kind: item.kind,
    title: item.kind === 'leave' ? '' : item.title,
    startDate: item.start,
    endDate: item.end === item.start ? '' : item.end,
    halfDay: item.halfDay,
    closesClasses: item.closesClasses,
    userId: item.userId ?? '',
    note: item.note,
  }
}

export const isDayOffKind = (kind: CalendarKind) => kind === 'holiday' || kind === 'closed'

/** What the API takes. */
export function toInput(form: EventForm): CalendarEventInput {
  const dayOff = isDayOffKind(form.kind)
  return {
    id: form.id,
    kind: form.kind,
    title: form.kind === 'leave' ? 'On leave' : form.title,
    startDate: form.startDate,
    endDate: form.endDate || null,
    halfDay: dayOff && form.halfDay,
    closesClasses: dayOff && !form.halfDay && form.closesClasses,
    userId: form.kind === 'leave' ? form.userId : null,
    note: form.note,
  }
}

/** Why the form cannot be saved yet, or null when it can. */
export function formProblem(form: EventForm): string | null {
  if (!form.startDate) return 'Choose a start date.'
  if (form.endDate && form.endDate < form.startDate) return 'The end date is before the start date.'
  if (form.kind === 'leave' && !form.userId) return 'Choose who is on leave.'
  if (form.kind !== 'leave' && !form.title.trim()) return 'Give it a name.'
  return null
}

/**
 * The date a fixed national day fills in. The year being looked at, unless that is this year and the day has gone
 * by, in which case the next year (a list is usually made for what is still ahead).
 */
export function holidayDate(month: number, day: number, viewedYear: number, today: string): string {
  const candidate = isoOf(viewedYear, month, day)
  return viewedYear === Number(today.slice(0, 4)) && candidate < today ? isoOf(viewedYear + 1, month, day) : candidate
}

const names = (list: string[]) =>
  list.length <= 2 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`

/**
 * Things worth a second look before saving. They never block: a leave on a holiday is odd, not wrong. The only
 * thing that blocks is `formProblem`.
 */
export function headsUp(
  form: EventForm,
  items: readonly CalendarItem[],
  rules: readonly WeeklyOffRule[],
  personName: string,
): string[] {
  if (!form.startDate || (form.endDate && form.endDate < form.startDate)) return []
  const from = form.startDate
  const to = form.endDate || form.startDate
  // The entry being changed is not a clash with itself.
  const hits = items.filter(
    (item) => (form.id === null || item.eventId !== form.id) && item.start <= to && item.end >= from,
  )
  const out: string[] = []
  const first = (item: CalendarItem) => (item.start < from ? from : item.start)

  if (form.kind === 'leave') {
    for (const item of hits.filter((i) => (i.kind === 'holiday' || i.kind === 'closed') && !i.halfDay)) {
      out.push(
        `${item.title} is already a ${item.kind === 'holiday' ? 'holiday' : 'closure'} on ${shortDay(first(item))}, so leave is not needed that day.`,
      )
    }
    const away = hits.filter((i) => i.kind === 'leave')
    const same = away.filter((i) => i.userId === form.userId)
    if (same.length) out.push(`${personName || 'This person'} is already on leave on some of these days.`)
    const others = [
      ...new Set(away.filter((i) => i.userId !== form.userId).map((i) => i.title.replace(/ on leave$/, ''))),
    ]
    if (others.length) out.push(`${names(others)} ${others.length === 1 ? 'is' : 'are'} also off in these dates.`)
  } else if (isDayOffKind(form.kind)) {
    for (const item of hits.filter((i) => i.kind === 'holiday' || i.kind === 'closed')) {
      out.push(`${item.title} is already on the calendar for ${shortDay(first(item))}.`)
    }
    if (from === to && isWeeklyOff(from, rules)) {
      out.push(`${shortDay(from)} is a ${WEEKDAY_FULL[isoWeekday(from) - 1]}, which is already a weekly off.`)
    }
    if (!form.halfDay && form.closesClasses) {
      for (const item of hits.filter((i) => i.kind === 'batch')) {
        out.push(
          item.key.startsWith('batch:end:')
            ? `${item.title} on ${shortDay(item.start)}: unless its end date was set by hand, it moves to the last day before this.`
            : `${item.title} on ${shortDay(item.start)}: no class that day, so its first class is the next class day.`,
        )
      }
    }
  }
  return out
}

/** What saving does, in plain words. Only what is true today: nothing here promises what is not built yet. */
export function effectsOf(form: EventForm, personName: string): string[] {
  if (form.kind === 'leave') {
    return [
      `Shown to the whole team as ${personName || 'their'} leave.`,
      'The note is seen only by admins, moderators and the person.',
      'No daily-update reminder goes to them on these days, and they are not counted as missing.',
    ]
  }
  if (isDayOffKind(form.kind)) {
    return [
      form.halfDay ? 'Shown as a half day. It stays a working day.' : 'Shown as a day off for the whole team.',
      form.halfDay || !form.closesClasses
        ? 'Student classes are marked as running.'
        : 'Student classes are closed: only an admin can mark attendance that day, and automatic batch end dates move to the last day before it.',
      form.halfDay
        ? 'Daily-update reminders still go out.'
        : 'Daily-update reminders skip it, and nobody is counted as missing.',
    ]
  }
  return ['Shown on the calendar only.', 'Working days and reminders are unchanged.']
}
