import 'server-only'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { createClient } from '@/lib/supabase/server'
import { getCachedCourseOptions } from '@/modules/courses/service'

export type MyCourse = { id: string; name: string }

/**
 * The courses a staff member calls their own: assigned to them (Settings > Instructor assignments) or pinned by them
 * on Attendance. Null when there is nothing to switch between: admins and moderators, and staff who are limited to
 * their assigned courses already.
 */
export async function getMyCourses(): Promise<MyCourse[] | null> {
  const profile = await getCurrentProfile()
  if (profile.role !== 'staff' || profile.courseScope === 'assigned') return null

  const supabase = await createClient()
  const [assigned, pinned, courses] = await Promise.all([
    supabase.from('course_trainers').select('course_id').eq('trainer_id', profile.id),
    supabase.from('user_pinned_courses').select('course_id').eq('user_id', profile.id),
    getCachedCourseOptions(),
  ])
  if (assigned.error) throw assigned.error
  if (pinned.error) throw pinned.error

  const mine = new Set([...(assigned.data ?? []), ...(pinned.data ?? [])].map((row) => String(row.course_id)))
  return courses.filter((course) => mine.has(course.id)).map(({ id, name }) => ({ id, name }))
}
