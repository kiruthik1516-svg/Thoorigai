import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'

/** The most courses one person keeps pinned on the attendance page. */
export const MAX_PINNED_COURSES = 12

const pinSchema = z.object({ courseId: z.string().trim().min(1).max(64) })

// Pins belong to the signed-in person. The database allows only their own rows, and only courses they can open.
export const POST = withApi(
  { roles: rolesFor('attendance', 'read'), body: pinSchema },
  async ({ supabase, body, user }) => {
    const { count, error: countError } = await supabase!
      .from('user_pinned_courses')
      .select('course_id', { count: 'exact', head: true })
      .eq('user_id', user!.id)
    if (countError) throw countError
    if ((count ?? 0) >= MAX_PINNED_COURSES) {
      return Response.json(
        { error: { message: `You can pin up to ${MAX_PINNED_COURSES} courses. Unpin one first.` } },
        { status: 400 },
      )
    }
    const { error } = await supabase!
      .from('user_pinned_courses')
      .upsert(
        { user_id: user!.id, course_id: body.courseId },
        { onConflict: 'user_id,course_id', ignoreDuplicates: true },
      )
    if (error) throw error
    return { pinned: true }
  },
)

export const DELETE = withApi(
  { roles: rolesFor('attendance', 'read'), query: pinSchema },
  async ({ supabase, query, user }) => {
    const { error } = await supabase!
      .from('user_pinned_courses')
      .delete()
      .eq('user_id', user!.id)
      .eq('course_id', query.courseId)
    if (error) throw error
    return { pinned: false }
  },
)
