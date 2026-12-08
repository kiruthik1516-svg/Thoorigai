import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'

const assignmentSchema = z.object({ courseId: z.string().min(1), trainerId: z.guid() })
const removeSchema = assignmentSchema

export const POST = withApi(
  { roles: rolesFor('catalog', 'update'), body: assignmentSchema },
  async ({ supabase, body, user }) => {
    const { data: trainer, error: profileError } = await supabase!
      .from('profiles')
      .select('id,role')
      .eq('id', body.trainerId)
      .maybeSingle()
    if (profileError) throw profileError
    if (trainer?.role !== 'staff' && trainer?.role !== 'moderator' && trainer?.role !== 'admin')
      return Response.json({ error: 'Choose an active team member.' }, { status: 400 })
    const { error } = await supabase!
      .from('course_trainers')
      .upsert(
        { course_id: body.courseId, trainer_id: body.trainerId, assigned_by: user!.id },
        { onConflict: 'course_id,trainer_id', ignoreDuplicates: true },
      )
    if (error) throw error
    return { assigned: true }
  },
)

export const DELETE = withApi(
  { roles: rolesFor('catalog', 'update'), query: removeSchema },
  async ({ supabase, query }) => {
    const { error, count } = await supabase!
      .from('course_trainers')
      .delete({ count: 'exact' })
      .eq('course_id', query.courseId)
      .eq('trainer_id', query.trainerId)
    if (error) throw error
    if (!count) return Response.json({ error: 'Assignment not found.' }, { status: 404 })
    return { removed: true }
  },
)
