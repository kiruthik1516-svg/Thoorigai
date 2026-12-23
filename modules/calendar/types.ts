/** What an entry on the team calendar is. `batch` is never stored: it is read from the students' enrolments. */
export type CalendarKind = 'holiday' | 'closed' | 'leave' | 'event'
export type CalendarItemKind = CalendarKind | 'batch'

/** The days the academy never works. `weeks` lists which occurrences in a month (1 = first) or null for every one. */
export type WeeklyOffRule = {
  /** ISO weekday: 1 = Monday ... 7 = Sunday. */
  weekday: number
  weeks: number[] | null
}

/** One row of calendar_events, as get_calendar returns it. */
export type CalendarEvent = {
  id: string
  kind: CalendarKind
  title: string
  startDate: string
  endDate: string
  halfDay: boolean
  closesClasses: boolean
  userId: string | null
  personName: string | null
  /** For leave: empty unless the reader is a manager or the person themselves. */
  note: string
}

/** A day someone marked as leave in Daily updates. Only the day and the person; never what they wrote. */
export type DailyLeave = { userId: string; personName: string; date: string }

/** Students starting or finishing a batch on a day. */
export type BatchMarker = {
  kind: 'start' | 'end'
  date: string
  course: string
  batch: string | null
  students: number
}

export type CalendarData = {
  weeklyOff: WeeklyOffRule[]
  events: CalendarEvent[]
  leave: DailyLeave[]
  batches: BatchMarker[]
}

/** What the month, agenda and year views draw: one shape for stored events, daily-update leave and batches. */
export type CalendarItem = {
  /** Stable across renders; used as the React key and to keep a bar in one lane. */
  key: string
  kind: CalendarItemKind
  /** The full name, as the day panel and agenda show it. */
  title: string
  /** The shorter text a month cell shows inside a bar. */
  chip: string
  start: string
  end: string
  halfDay: boolean
  closesClasses: boolean
  note: string
  /** What the entry is, in words: "Public holiday", "Leave · from Daily updates", "Batch starts · 6 students". */
  detail: string
  /** The calendar_events row, when this item comes from one: only those can be edited or deleted. */
  eventId: string | null
  userId: string | null
}

/** The form behind "Add to calendar" and "Edit". */
export type CalendarEventInput = {
  id?: string | null
  kind: CalendarKind
  title: string
  startDate: string
  endDate?: string | null
  halfDay: boolean
  closesClasses: boolean
  userId?: string | null
  note: string
}

/** Someone who can be put on leave. */
export type CalendarPerson = { userId: string; name: string }
