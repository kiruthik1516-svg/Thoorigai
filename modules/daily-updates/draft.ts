import type { DailyActivity } from './types'

const EMPTY: DailyActivity = {
  attendanceMarks: 0,
  attendanceStudents: 0,
  attendanceCourses: [],
  studentsAdded: 0,
  studentsUpdated: 0,
  paymentsRecorded: 0,
  assessmentsCreated: 0,
  scoresEntered: 0,
  materialsAdded: 0,
  certificatesIssued: 0,
}

/** Reads the activity JSON from the database, treating anything missing or malformed as zero. */
export function parseActivity(value: unknown): DailyActivity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...EMPTY }
  const raw = value as Record<string, unknown>
  const count = (key: keyof DailyActivity) => {
    const n = Number(raw[key])
    return Number.isSafeInteger(n) && n > 0 ? n : 0
  }
  return {
    attendanceMarks: count('attendanceMarks'),
    attendanceStudents: count('attendanceStudents'),
    attendanceCourses: Array.isArray(raw.attendanceCourses)
      ? raw.attendanceCourses.filter((c): c is string => typeof c === 'string' && c.trim() !== '')
      : [],
    studentsAdded: count('studentsAdded'),
    studentsUpdated: count('studentsUpdated'),
    paymentsRecorded: count('paymentsRecorded'),
    assessmentsCreated: count('assessmentsCreated'),
    scoresEntered: count('scoresEntered'),
    materialsAdded: count('materialsAdded'),
    certificatesIssued: count('certificatesIssued'),
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The day's app activity as short lines, e.g. "Marked attendance for 24 students (Python)". */
export function activityLines(activity: DailyActivity): string[] {
  const lines: string[] = []
  if (activity.attendanceMarks > 0) {
    const who = activity.attendanceStudents > 0 ? plural(activity.attendanceStudents, 'student') : 'students'
    const where = activity.attendanceCourses.length > 0 ? ` (${activity.attendanceCourses.join(', ')})` : ''
    lines.push(`Marked attendance for ${who}${where}`)
  }
  if (activity.studentsAdded > 0) lines.push(`Added ${plural(activity.studentsAdded, 'new student')}`)
  if (activity.studentsUpdated > 0) lines.push(`Updated ${plural(activity.studentsUpdated, 'student record')}`)
  if (activity.paymentsRecorded > 0) lines.push(`Recorded ${plural(activity.paymentsRecorded, 'payment')}`)
  if (activity.assessmentsCreated > 0) lines.push(`Created ${plural(activity.assessmentsCreated, 'assessment')}`)
  if (activity.scoresEntered > 0) lines.push(`Entered ${plural(activity.scoresEntered, 'score')}`)
  if (activity.materialsAdded > 0) lines.push(`Uploaded ${plural(activity.materialsAdded, 'course material')}`)
  if (activity.certificatesIssued > 0) lines.push(`Issued ${plural(activity.certificatesIssued, 'certificate')}`)
  return lines
}

/** Text to start the "What I did" box with: one bullet per activity line, then a line to add the rest. */
export function activityDraft(activity: DailyActivity): string {
  const lines = activityLines(activity)
  return lines.length === 0 ? '' : `${lines.map((line) => `- ${line}`).join('\n')}\n- `
}
