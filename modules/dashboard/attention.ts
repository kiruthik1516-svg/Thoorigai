import type { Student } from '@/lib/types'
import type { UpdatePrompt } from '@/modules/daily-updates/days'

/** A student named in a "Needs attention" item, linked to their page. */
export type AttentionStudent = {
  registerId: number
  name: string
  course: string
  /** Rupees still owed; only for the fees item. */
  balance?: number
}

export type AttentionItem =
  /** The signed-in person's own daily update is missing (or due today). Added by the page, not by buildAttentionItems. */
  | { kind: 'myUpdate'; prompt: UpdatePrompt }
  | { kind: 'certificates'; count: number; students: AttentionStudent[] }
  | { kind: 'fees'; count: number; totalBalance: number; students: AttentionStudent[] }
  | { kind: 'attendance'; lastMarkedDate: string | null; daysSinceLastMarked: number | null }
  | { kind: 'updates'; date: string; missing: string[]; unseen: number }

/**
 * Work the dashboard should put in front of the admin, most useful first:
 * students who have finished and paid in full but hold no certificate, students who still owe fees,
 * a day with no attendance marked yet, and the team's daily updates. Items with nothing to do are left out.
 */
export function buildAttentionItems(input: {
  students: Student[]
  /** Register numbers of students holding a certificate that is not revoked. */
  certifiedRegisterIds: ReadonlySet<number>
  /** Attendance marks recorded today (India time). */
  markedToday: number
  /** Most recent day with any attendance mark, YYYY-MM-DD. */
  lastMarkedDate: string | null
  /** Today in India, YYYY-MM-DD. */
  today: string
  /** The team's daily updates for one working day (managers only): who has not posted, and how many are unread. */
  dailyUpdates?: { date: string; missing: string[]; unseen: number } | null
}): AttentionItem[] {
  const items: AttentionItem[] = []
  const toEntry = (s: Student, balance?: number): AttentionStudent => ({
    registerId: s.registerId,
    name: s.name,
    course: s.course,
    ...(balance === undefined ? {} : { balance }),
  })

  // Newest students first: the people most likely still waiting for their certificate.
  // Only finished courses: the batch end date has passed (none recorded means not known to have finished).
  // A zero fee means the fee is hidden from this role, so "paid in full" cannot be judged.
  const uncertified = input.students
    .filter(
      (s) =>
        s.batchEndDate !== undefined &&
        s.batchEndDate < input.today &&
        s.total > 0 &&
        s.status === 'Fully Paid' &&
        !input.certifiedRegisterIds.has(s.registerId),
    )
    .sort((a, b) => b.registerId - a.registerId)
  if (uncertified.length > 0) {
    items.push({
      kind: 'certificates',
      count: uncertified.length,
      students: uncertified.map((s) => toEntry(s)),
    })
  }

  // Largest balance first.
  const owing = input.students
    .map((s) => ({ s, balance: Math.max(0, s.total - s.paid) }))
    .filter(({ balance }) => balance > 0)
    .sort((a, b) => b.balance - a.balance || a.s.registerId - b.s.registerId)
  if (owing.length > 0) {
    items.push({
      kind: 'fees',
      count: owing.length,
      totalBalance: owing.reduce((sum, { balance }) => sum + balance, 0),
      students: owing.map(({ s, balance }) => toEntry(s, balance)),
    })
  }

  if (input.markedToday === 0 && input.students.length > 0) {
    items.push({
      kind: 'attendance',
      lastMarkedDate: input.lastMarkedDate,
      daysSinceLastMarked: input.lastMarkedDate ? daysBetween(input.lastMarkedDate, input.today) : null,
    })
  }

  const updates = input.dailyUpdates
  if (updates && (updates.missing.length > 0 || updates.unseen > 0)) {
    items.push({ kind: 'updates', ...updates })
  }

  return items
}

function daysBetween(fromIso: string, toIso: string): number {
  const ms = Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)
  return Math.max(0, Math.round(ms / 86_400_000))
}
