import type { Student } from '@/lib/types'

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * How a student's course reads in lists. Imported students keep their track in `batch` ("Full Stack - Python");
 * that is the course they are learning, so it leads, with the plan they enrolled on ("Professional Course · 6 Months")
 * underneath. Students enrolled in the app have a date in `batch`, so their plan name leads on its own.
 */
export function courseLabel(
  student: Pick<Student, 'course' | 'batch'>,
  durationByCourse: ReadonlyMap<string, string | undefined>,
): { title: string; plan: string | null } {
  const track = student.batch.trim()
  const duration = durationByCourse.get(student.course.trim().toLowerCase())
  const plan = [student.course, duration && duration !== 'null' ? duration : null].filter(Boolean).join(' · ')
  if (track && !DATE_ONLY.test(track)) return { title: track, plan }
  return { title: student.course, plan: duration && duration !== 'null' ? duration : null }
}
