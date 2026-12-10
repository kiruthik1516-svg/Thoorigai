import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { createClient } from '@/lib/supabase/server'
import { TrainerAssignments } from '@/modules/courses/components/TrainerAssignments'

export const metadata: Metadata = { title: 'Trainers' }

export default async function TrainerSettingsPage() {
  await requirePermission('catalog', 'update')
  const supabase = await createClient()
  const [
    { data: courses, error: courseError },
    { data: trainers, error: trainerError },
    { data: assignments, error: assignmentError },
  ] = await Promise.all([
    supabase.from('courses').select('id,name').order('name').limit(200),
    supabase
      .from('profiles')
      .select('id,full_name')
      .in('role', ['staff', 'moderator', 'admin'])
      .order('full_name')
      .limit(200),
    supabase.from('course_trainers').select('course_id,trainer_id').order('course_id').limit(1000),
  ])
  if (courseError) throw courseError
  if (trainerError) throw trainerError
  if (assignmentError) throw assignmentError

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Instructor assignments</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            Trainers assigned to a course get its notifications. Staff see every course unless they are limited to their
            assigned courses (Users and roles → Edit → Course access).
          </p>
        </div>
      </div>
      <TrainerAssignments
        courses={(courses ?? []).map((row) => ({ id: String(row.id), name: String(row.name) }))}
        trainers={(trainers ?? []).map((row) => ({ id: String(row.id), name: String(row.full_name) }))}
        initialAssignments={(assignments ?? []).map((row) => ({
          courseId: String(row.course_id),
          trainerId: String(row.trainer_id),
        }))}
      />
    </div>
  )
}
