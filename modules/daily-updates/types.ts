import type { Role } from '@/lib/types'

/** Counts of one person's changes on one day, from the audit log (my_daily_activity). */
export type DailyActivity = {
  attendanceMarks: number
  attendanceStudents: number
  attendanceCourses: string[]
  studentsAdded: number
  studentsUpdated: number
  paymentsRecorded: number
  assessmentsCreated: number
  scoresEntered: number
  materialsAdded: number
  certificatesIssued: number
}

export type DailyUpdateStatus = 'posted' | 'leave'

export type DailyUpdateReply = {
  id: string
  authorId: string | null
  authorName: string
  body: string
  createdAt: string
}

export type DailyUpdate = {
  id: string
  userId: string
  workDate: string
  status: DailyUpdateStatus
  done: string
  nextPlan: string
  blockers: string
  activity: DailyActivity
  acknowledgedByName: string | null
  acknowledgedAt: string | null
  createdAt: string
  updatedAt: string
  replies: DailyUpdateReply[]
}

/** One person's line in the managers' team view for a day. */
export type TeamMemberDay = {
  userId: string
  name: string
  role: Role
  update: DailyUpdate | null
}

/** One person's row in the managers' week grid: their update for each working day, by date. */
export type TeamMemberWeek = {
  userId: string
  name: string
  role: Role
  updates: Record<string, DailyUpdate>
}
