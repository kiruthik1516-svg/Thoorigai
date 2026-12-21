import { addDaysIso, indiaToday } from '@/lib/dates'
import type { TeamMemberDay } from './types'

/**
 * The academy's working week for daily updates: Monday to Saturday, India time.
 * Nobody is reminded or counted as missing on a Sunday (decision 2026-12-05), though an update can still be posted.
 */

/** How many of a person's own updates "Your history" loads: about five months of a Monday to Saturday week. */
export const HISTORY_LIMIT = 120

/** The 6 pm reminder (pg_cron, 12:30 UTC). After this hour, today's missing updates count as missing. */
export const REMINDER_HOUR = 18

const INDIA_HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' })

/** The hour (0-23) in India at an instant. */
export function indiaHour(now: Date = new Date()): number {
  return Number(INDIA_HOUR.format(now)) % 24
}

/** 1 = Monday ... 7 = Sunday, for a YYYY-MM-DD date. */
function isoWeekday(isoDate: string): number {
  const day = new Date(`${isoDate}T00:00:00.000Z`).getUTCDay()
  return day === 0 ? 7 : day
}

export function isWorkingDay(isoDate: string): boolean {
  return isoWeekday(isoDate) !== 7
}

/** The working day before a date: Saturday for a Monday or a Sunday. */
export function previousWorkingDay(isoDate: string): string {
  let day = addDaysIso(isoDate, -1)
  while (!isWorkingDay(day)) day = addDaysIso(day, -1)
  return day
}

/**
 * The day the managers' dashboard reports on: today once the 6 pm reminder has gone out,
 * otherwise the last working day (so on a Monday morning, Saturday).
 */
export function attentionDay(now: Date = new Date()): string {
  const today = indiaToday(now)
  return isWorkingDay(today) && indiaHour(now) >= REMINDER_HOUR ? today : previousWorkingDay(today)
}

/** Monday of the week a date falls in. */
export function weekStart(isoDate: string): string {
  return addDaysIso(isoDate, 1 - isoWeekday(isoDate))
}

/** The six working days (Monday to Saturday) of the week a date falls in. */
export function workingWeek(isoDate: string): string[] {
  const monday = weekStart(isoDate)
  return [0, 1, 2, 3, 4, 5].map((offset) => addDaysIso(monday, offset))
}

/** Who has not posted for the day, and how many posted updates the manager has not marked as seen. */
export function summarizeTeamDay(
  members: TeamMemberDay[],
  currentUserId: string,
): { missing: string[]; unseen: number } {
  return {
    missing: members.filter((m) => !m.update).map((m) => m.name),
    unseen: members.filter(
      (m) => m.userId !== currentUserId && m.update?.status === 'posted' && !m.update.acknowledgedAt,
    ).length,
  }
}

/** The nudge on a person's own dashboard, if any. */
export type UpdatePrompt = { kind: 'yesterday' | 'today'; date: string }

/**
 * Yesterday's update can still be posted today, so a missing one is the first thing to mention.
 * Today's is mentioned from 5 pm, an hour before the reminder.
 */
export function updatePrompt(
  postedDates: ReadonlySet<string>,
  now: Date = new Date(),
  /** The India date the account was created; no prompt about a day before it. */
  joinedOn: string | null = null,
): UpdatePrompt | null {
  const today = indiaToday(now)
  const yesterday = addDaysIso(today, -1)
  const wasHere = !joinedOn || yesterday >= joinedOn
  if (wasHere && isWorkingDay(yesterday) && !postedDates.has(yesterday)) return { kind: 'yesterday', date: yesterday }
  if (isWorkingDay(today) && indiaHour(now) >= REMINDER_HOUR - 1 && !postedDates.has(today)) {
    return { kind: 'today', date: today }
  }
  return null
}
