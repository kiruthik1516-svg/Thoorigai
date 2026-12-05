import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Role } from '@/lib/types'
import { activeRoles, can, type Action, type Resource } from '@/lib/auth/permissions'

/** Which courses a staff member sees: every course, or only the ones assigned in Settings > Trainers. */
export type CourseScope = 'all' | 'assigned'

export type CurrentProfile = { id: string; role: Role; fullName: string; courseScope: CourseScope }

export const getCurrentProfile = cache(async (): Promise<CurrentProfile> => {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) redirect('/login')

  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, course_scope')
    .eq('id', user.id)
    .maybeSingle()
  if (error || !data || !activeRoles.includes(data.role as Role)) redirect('/login')

  return {
    id: user.id,
    role: data.role as Role,
    fullName: data.full_name ?? '',
    courseScope: data.course_scope === 'assigned' ? 'assigned' : 'all',
  }
})

export async function requirePermission(resource: Resource, action: Action): Promise<CurrentProfile> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, resource, action)) redirect('/')
  return profile
}
