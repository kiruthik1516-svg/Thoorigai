import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { paiseToRupees } from '@/lib/money'
import { unstable_cache, revalidateTag } from 'next/cache'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'
import { selectCourses } from '@/lib/supabase/courses'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { activeRoles, can } from '@/lib/auth/permissions'
import { ConflictError, ForbiddenError } from '@/lib/http/errors'
import type { Course, CourseCategory } from '@/lib/types'
import type { TablesUpdate } from '@/lib/supabase/database.types'

const readCachedCourseOptions = unstable_cache(
  async () => {
    const supabase = getSupabaseAdminClient()
    const { data, error } = await supabase
      .from('courses')
      .select('id,name,fee,duration,description,gst_inclusive,category_id,category:course_categories(id,name,duration)')
      .order('name')
      .limit(200)
    if (error) throw error
    return (data ?? []).map((course) => ({
      id: String(course.id),
      name: String(course.name),
      fee: paiseToRupees(Number(course.fee)),
      duration: course.duration == null ? '' : String(course.duration),
      description: course.description ?? undefined,
      gstInclusive: Boolean(course.gst_inclusive),
      categoryId: course.category_id ? String(course.category_id) : undefined,
      categoryName: course.category?.name ? String(course.category.name) : undefined,
    }))
  },
  ['course-options-v2'],
  { revalidate: 3600, tags: ['course-options'] },
)

export async function listCourseCategories(): Promise<CourseCategory[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('course_categories')
    // courses(count) would need every courses column, and staff cannot read the price; count ids instead.
    .select('id, name, duration, created_at, updated_at, courses(id)')
    .order('name')
  if (error) throw error
  return (data ?? []).map((cat) => ({
    id: String(cat.id),
    name: String(cat.name),
    duration: String(cat.duration),
    createdAt: cat.created_at ? String(cat.created_at) : undefined,
    updatedAt: cat.updated_at ? String(cat.updated_at) : undefined,
    courseCount: Array.isArray(cat.courses) ? cat.courses.length : 0,
  }))
}

/** A category name already taken (ignoring case and stray spaces), or null. `exceptId` skips the category being edited. */
async function categoryNameTaken(
  supabase: Awaited<ReturnType<typeof createClient>>,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  let query = supabase
    .from('course_categories')
    .select('id')
    .ilike(
      'name',
      name.replace(/[\\%_]/g, (m) => `\\${m}`),
    )
  if (exceptId) query = query.neq('id', exceptId)
  const { data, error } = await query.limit(1)
  if (error) throw error
  return (data ?? []).length > 0
}

function duplicateCategoryError(name: string) {
  return new ConflictError(`A category named "${name}" already exists. Choose a different name.`)
}

export async function createCourseCategory(input: { name: string; duration: string }): Promise<CourseCategory> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'catalog', 'update'))
    throw new ForbiddenError('Only admins and moderators can create categories.')

  const supabase = await createClient()
  const name = input.name.trim()
  if (await categoryNameTaken(supabase, name)) throw duplicateCategoryError(name)
  const { data, error } = await supabase
    .from('course_categories')
    .insert({
      name,
      duration: input.duration.trim(),
    })
    .select('id, name, duration, created_at, updated_at')
    .single()
  // Two people saving the same name at once: the unique rule in the database catches the second.
  if (error?.code === '23505') throw duplicateCategoryError(name)
  if (error) throw error
  revalidateTag('course-options', { expire: 0 })
  return {
    id: String(data.id),
    name: String(data.name),
    duration: data.duration == null ? '' : String(data.duration),
    createdAt: String(data.created_at),
    updatedAt: String(data.updated_at),
    courseCount: 0,
  }
}

export async function updateCourseCategory(
  id: string,
  input: { name?: string; duration?: string },
): Promise<CourseCategory> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'catalog', 'update'))
    throw new ForbiddenError('Only admins and moderators can update categories.')

  const supabase = await createClient()
  const updates: TablesUpdate<'course_categories'> = { updated_at: new Date().toISOString() }
  if (input.name !== undefined) updates.name = input.name.trim()
  if (input.duration !== undefined) updates.duration = input.duration.trim()
  if (updates.name && (await categoryNameTaken(supabase, updates.name, id))) throw duplicateCategoryError(updates.name)

  const { data, error } = await supabase
    .from('course_categories')
    .update(updates)
    .eq('id', id)
    .select('id, name, duration, created_at, updated_at')
    .single()
  if (error?.code === '23505' && updates.name) throw duplicateCategoryError(updates.name)
  if (error) throw error
  revalidateTag('course-options', { expire: 0 })
  return {
    id: String(data.id),
    name: String(data.name),
    duration: data.duration == null ? '' : String(data.duration),
    createdAt: String(data.created_at),
    updatedAt: String(data.updated_at),
  }
}

export async function deleteCourseCategory(id: string): Promise<void> {
  const profile = await getCurrentProfile()
  if (!can(profile.role, 'catalog', 'update'))
    throw new ForbiddenError('Only admins and moderators can delete categories.')

  const supabase = await createClient()
  const { error } = await supabase.from('course_categories').delete().eq('id', id)
  if (error) throw error
  revalidateTag('course-options', { expire: 0 })
}

export async function listCoursePage(options: {
  page: number
  pageSize: number
  search: string
  sort: string
  direction: 'asc' | 'desc'
  categoryId?: string
}): Promise<{ data: Course[]; totalCount: number }> {
  const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()])
  const withFees = can(profile.role, 'payments', 'read')
  const offset = (options.page - 1) * options.pageSize
  let query = selectCourses(supabase, {
    withFees,
    columns: '*, category:course_categories(id, name, duration)',
    count: 'exact',
  })

  if (options.search) {
    query = query.ilike('name', `%${options.search.replace(/[\\%_,()]/g, ' ').trim()}%`)
  }

  if (options.categoryId) {
    if (options.categoryId === 'uncategorized') {
      query = query.is('category_id', null)
    } else {
      query = query.eq('category_id', options.categoryId)
    }
  }

  // Sorting by price is only for those who can read it.
  const allowedSort = withFees
    ? (['name', 'fee', 'duration', 'created_at'] as const)
    : (['name', 'duration', 'created_at'] as const)
  const sort = (allowedSort as readonly string[]).includes(options.sort) ? options.sort : 'name'
  const { data, error, count } = await query
    .order(sort, { ascending: options.direction === 'asc' })
    .range(offset, offset + options.pageSize - 1)
  if (error) throw error

  return {
    data: (data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      fee: withFees ? paiseToRupees(Number(row.fee)) : 0,
      duration: row.duration == null ? '' : String(row.duration),
      description: row.description ? String(row.description) : undefined,
      gstInclusive: Boolean(row.gst_inclusive),
      categoryId: row.category_id ? String(row.category_id) : undefined,
      categoryName: row.category?.name ? String(row.category.name) : undefined,
    })),
    totalCount: count ?? 0,
  }
}

export async function getCourse(courseId: string): Promise<Course | null> {
  const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()])
  const withFees = can(profile.role, 'payments', 'read')
  const { data, error } = await selectCourses(supabase, {
    withFees,
    columns: '*, category:course_categories(id,name,duration)',
  })
    .eq('id', courseId)
    .maybeSingle()
  if (error) throw error
  return data
    ? {
        id: String(data.id),
        name: String(data.name),
        fee: withFees ? paiseToRupees(Number(data.fee)) : 0,
        duration: data.duration == null ? '' : String(data.duration),
        description: data.description ?? undefined,
        gstInclusive: Boolean(data.gst_inclusive),
        categoryId: data.category_id ? String(data.category_id) : undefined,
        categoryName: data.category?.name ? String(data.category.name) : undefined,
      }
    : null
}

export async function listCourseOptions(): Promise<Course[]> {
  const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()])
  const showFees = can(profile.role, 'payments', 'read')
  const { data, error } = await selectCourses(supabase, {
    withFees: showFees,
    columns: '*, category:course_categories(id,name,duration)',
  })
    .order('name')
    .limit(200)
  if (error) throw error
  return (data ?? []).map((course) => ({
    id: String(course.id),
    name: String(course.name),
    fee: showFees ? paiseToRupees(Number(course.fee)) : 0,
    duration: course.duration == null ? '' : String(course.duration),
    description: course.description ?? undefined,
    gstInclusive: Boolean(course.gst_inclusive),
    categoryId: course.category_id ? String(course.category_id) : undefined,
    categoryName: course.category?.name ? String(course.category.name) : undefined,
  }))
}

/**
 * Return the shared, role-independent course choices after checking the caller's course-read permission.
 * The course table's SELECT policy grants the same complete catalog to every supported role.
 */
export async function getCachedCourseOptions() {
  const profile = await getCurrentProfile()
  if (!activeRoles.includes(profile.role)) throw new ForbiddenError()
  const courses = await readCachedCourseOptions()
  // Admins and moderators work on every course.
  if (profile.role === 'admin' || profile.role === 'moderator') return courses
  // Staff do not see money, so the fee is not sent to their pages.
  if (profile.courseScope !== 'assigned') return courses.map((course) => ({ ...course, fee: 0 }))
  // A staff member limited to their assigned courses (RLS on course_trainers: own rows; can_access_course).
  const supabase = await createClient()
  const { data, error } = await supabase.from('course_trainers').select('course_id').eq('trainer_id', profile.id)
  if (error) throw error
  const assigned = new Set((data ?? []).map((row) => String(row.course_id)))
  // Staff do not see money, so the fee is not sent to their pages.
  return courses.filter((course) => assigned.has(course.id)).map((course) => ({ ...course, fee: 0 }))
}
