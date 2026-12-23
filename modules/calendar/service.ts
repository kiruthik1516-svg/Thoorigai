import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { ConflictError, ForbiddenError, InternalError, NotFoundError, ValidationError } from '@/lib/http/errors'
import type { ClassClosure } from './closures'
import { parseCalendar, parseClassClosures, parseWorkingCalendar } from './parse'
import type { CalendarData, CalendarEventInput, CalendarPerson } from './types'
import type { WorkingCalendar } from './working'

// The database decides what each person may read (get_calendar hides a leave note from staff and the courses a
// limited staff member cannot see) and checks every write (save_calendar_event, delete_calendar_event). These
// functions only shape the results and turn the database's refusals into messages a person can act on.

/** "CALENDAR_DATES: the end cannot be before the start" -> "the end cannot be before the start". */
const readable = (message: string) => message.replace(/^CALENDAR_[A-Z_]+:\s*/, '')

function calendarError(error: { code?: string; message?: string } | null): never {
  const message = error?.message ?? ''
  if (error?.code === '42501') throw new ForbiddenError('Only admins and moderators change the calendar.')
  if (error?.code === '23505' || message.includes('CALENDAR_DUPLICATE')) throw new ConflictError(readable(message))
  if (error?.code === 'P0002' || message.includes('CALENDAR_NOT_FOUND')) {
    throw new NotFoundError('That calendar entry was not found. It may have been removed.')
  }
  if (error?.code === '22023' || message.includes('CALENDAR_')) throw new ValidationError(readable(message))
  throw new InternalError('Could not save to the calendar. Please try again.')
}

/** Everything the calendar shows for a run of days (at most 400). */
export async function getCalendar(from: string, to: string): Promise<CalendarData> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_calendar', { p_from: from, p_to: to })
  if (error) throw new InternalError('Could not load the calendar.')
  try {
    return parseCalendar(data)
  } catch {
    throw new InternalError('The calendar came back in a shape this version does not understand.')
  }
}

/**
 * The days the team does not work and who is on leave, between two days (at most 62). Light enough for the daily
 * updates pages and the dashboard; callers that can do without it catch the error and fall back to NO_WORKING_CALENDAR.
 */
export async function getWorkingCalendar(from: string, to: string): Promise<WorkingCalendar> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_working_calendar', { p_from: from, p_to: to })
  if (error) throw new InternalError('Could not load the working days.')
  try {
    return parseWorkingCalendar(data)
  } catch {
    throw new InternalError('The working days came back in a shape this version does not understand.')
  }
}

/**
 * The days student classes are closed between two days (at most 2000), each with the name of the holiday or closure.
 * The registration and student pages use it to work out the same end date the database does, the attendance page to
 * say why a day cannot be marked, and the log sheet to mark the day. Callers that can do without it catch the error
 * and fall back to NO_CLASS_CLOSURES.
 */
export async function getClassClosures(from: string, to: string): Promise<ClassClosure[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_class_closures', { p_from: from, p_to: to })
  if (error) throw new InternalError('Could not load the days classes are closed.')
  try {
    return parseClassClosures(data)
  } catch {
    throw new InternalError('The closed days came back in a shape this version does not understand.')
  }
}

/** Adds an event, or changes one when an id is given. Admins and moderators. */
export async function saveCalendarEvent(input: CalendarEventInput): Promise<{ id: string }> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'calendar', input.id ? 'update' : 'create')) {
    throw new ForbiddenError('Only admins and moderators change the calendar.')
  }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('save_calendar_event', {
    // The function takes null for a new entry; the generated type cannot say so.
    p_id: (input.id ?? null) as unknown as string,
    p_kind: input.kind,
    p_title: input.title,
    p_start_date: input.startDate,
    p_end_date: input.endDate || undefined,
    p_half_day: input.halfDay,
    p_closes_classes: input.closesClasses,
    p_user_id: input.userId || undefined,
    p_note: input.note,
  })
  if (error) calendarError(error)
  const id = data && typeof data === 'object' && !Array.isArray(data) ? data.id : null
  if (typeof id !== 'string') throw new InternalError('Could not save to the calendar. Please try again.')
  return { id }
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'calendar', 'delete'))
    throw new ForbiddenError('Only admins and moderators change the calendar.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('delete_calendar_event', { p_id: id })
  if (error) calendarError(error)
}

/** Who can be put on leave: everyone who can sign in. For the people who change the calendar; others get an empty list. */
export async function listLeavePeople(): Promise<CalendarPerson[]> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'calendar', 'create')) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .in('role', ['admin', 'moderator', 'staff'])
    .is('disabled_at', null)
    .is('removed_at', null)
    .order('full_name')
  if (error) throw new InternalError('Could not load the team.')
  return (data ?? []).map((person) => ({ userId: String(person.id), name: person.full_name?.trim() || 'Unnamed user' }))
}
