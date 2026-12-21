import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { ForbiddenError, InternalError, NotFoundError, ValidationError } from '@/lib/http/errors'
import type { Role } from '@/lib/types'
import { HISTORY_LIMIT } from './days'
import { parseActivity } from './draft'
import type { DailyActivity, DailyUpdate, DailyUpdateStatus, TeamMemberDay, TeamMemberWeek } from './types'

// The database decides whose rows each person sees (policy daily_updates_read) and checks every write
// (save_daily_update, acknowledge_daily_update, add_daily_update_reply). These functions shape the results.

const UPDATE_COLUMNS =
  'id, user_id, work_date, status, done, next_plan, blockers, activity, acknowledged_by_name, acknowledged_at, created_at, updated_at, daily_update_replies(id, author_id, author_name, body, created_at)'

type UpdateRow = {
  id: string
  user_id: string
  work_date: string
  status: string
  done: string
  next_plan: string
  blockers: string
  activity: unknown
  acknowledged_by_name: string | null
  acknowledged_at: string | null
  created_at: string
  updated_at: string
  daily_update_replies?: Array<{
    id: string
    author_id: string | null
    author_name: string
    body: string
    created_at: string
  }> | null
}

export function toDailyUpdate(row: UpdateRow): DailyUpdate {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    workDate: String(row.work_date),
    status: row.status === 'leave' ? 'leave' : 'posted',
    done: row.done ?? '',
    nextPlan: row.next_plan ?? '',
    blockers: row.blockers ?? '',
    activity: parseActivity(row.activity),
    acknowledgedByName: row.acknowledged_by_name ?? null,
    acknowledgedAt: row.acknowledged_at ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    replies: (row.daily_update_replies ?? [])
      .map((reply) => ({
        id: String(reply.id),
        authorId: reply.author_id ? String(reply.author_id) : null,
        authorName: reply.author_name,
        body: reply.body,
        createdAt: String(reply.created_at),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }
}

/** Maps the database's refusals to messages a person can act on. */
function dailyUpdateError(error: { code?: string; message?: string } | null): never {
  const message = error?.message ?? ''
  if (error?.code === '42501') throw new ForbiddenError('You cannot do that with daily updates.')
  if (message.includes('DAILY_UPDATE_LOCKED'))
    throw new ValidationError('That day is locked. An update can be written on its day and the day after.')
  if (message.includes('DAILY_UPDATE_EMPTY')) throw new ValidationError('Write what you did, or mark the day as leave.')
  if (message.includes('DAILY_UPDATE_REPLY_LENGTH')) throw new ValidationError('A reply is 1 to 2000 characters.')
  if (message.includes('DAILY_UPDATE_NOT_FOUND')) throw new NotFoundError('That update was not found.')
  throw new InternalError('Could not save the daily update. Please try again.')
}

/** The signed-in person's own updates, newest first. */
export async function listMyDailyUpdates(limit = HISTORY_LIMIT): Promise<DailyUpdate[]> {
  const [profile, supabase] = await Promise.all([getCurrentProfile(), createClient()])
  const { data, error } = await supabase
    .from('daily_updates')
    .select(UPDATE_COLUMNS)
    .eq('user_id', profile.id)
    .order('work_date', { ascending: false })
    .limit(limit)
  if (error) throw new InternalError('Could not load your daily updates.')
  return (data ?? []).map((row) => toDailyUpdate(row as UpdateRow))
}

/** What the signed-in person did in the app on a day, for the draft. */
export async function getMyActivity(workDate: string): Promise<DailyActivity> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('my_daily_activity', { p_work_date: workDate })
  if (error) throw new InternalError('Could not load your activity for the day.')
  return parseActivity(data)
}

/** Everyone on the team (admins, moderators and staff who can sign in), and their updates between two days. */
async function loadTeam(from: string, to: string) {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'updates', 'manage')) throw new ForbiddenError('Only admins and moderators see the team.')
  const supabase = await createClient()
  const [people, updates] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .in('role', ['admin', 'moderator', 'staff'])
      .is('disabled_at', null)
      .is('removed_at', null)
      .order('full_name'),
    supabase.from('daily_updates').select(UPDATE_COLUMNS).gte('work_date', from).lte('work_date', to),
  ])
  if (people.error || updates.error) throw new InternalError("Could not load the team's updates.")
  return {
    people: (people.data ?? []).map((person) => ({
      userId: String(person.id),
      name: person.full_name?.trim() || 'Unnamed user',
      role: person.role as Role,
    })),
    updates: (updates.data ?? []).map((row) => toDailyUpdate(row as UpdateRow)),
  }
}

/** Everyone on the team and their update for one day. Admins and moderators only. */
export async function getTeamDay(workDate: string): Promise<TeamMemberDay[]> {
  const { people, updates } = await loadTeam(workDate, workDate)
  const byUser = new Map(updates.map((update) => [update.userId, update]))
  return people.map((person) => ({ ...person, update: byUser.get(person.userId) ?? null }))
}

/** Everyone on the team and their updates for a run of days (the week grid). Admins and moderators only. */
export async function getTeamWeek(days: string[]): Promise<TeamMemberWeek[]> {
  const sorted = [...days].sort()
  const { people, updates } = await loadTeam(sorted[0], sorted[sorted.length - 1])
  return people.map((person) => ({
    ...person,
    updates: Object.fromEntries(updates.filter((u) => u.userId === person.userId).map((u) => [u.workDate, u])),
  }))
}

/** Which of these days the signed-in person has an update for (posted or leave). */
export async function getMyUpdateDates(days: string[]): Promise<Set<string>> {
  const [profile, supabase] = await Promise.all([getCurrentProfile(), createClient()])
  const { data, error } = await supabase
    .from('daily_updates')
    .select('work_date')
    .eq('user_id', profile.id)
    .in('work_date', days)
  if (error) throw new InternalError('Could not load your daily updates.')
  return new Set((data ?? []).map((row) => String(row.work_date)))
}

export async function saveDailyUpdate(input: {
  workDate: string
  status: DailyUpdateStatus
  done: string
  nextPlan: string
  blockers: string
}): Promise<DailyUpdate> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('save_daily_update', {
    p_work_date: input.workDate,
    p_status: input.status,
    p_done: input.done,
    p_next_plan: input.nextPlan,
    p_blockers: input.blockers,
  })
  if (error || !data) dailyUpdateError(error)
  return toDailyUpdate(data as unknown as UpdateRow)
}

export async function acknowledgeDailyUpdate(updateId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('acknowledge_daily_update', { p_update_id: updateId })
  if (error) dailyUpdateError(error)
}

export async function addDailyUpdateReply(updateId: string, body: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('add_daily_update_reply', { p_update_id: updateId, p_body: body })
  if (error) dailyUpdateError(error)
}
