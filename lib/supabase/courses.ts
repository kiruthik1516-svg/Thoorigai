import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Every courses column a signed-in user may read from the table. The price (fee) is not among
 * them: the database hides it (20261214120000_shared_rate_limits_and_hidden_course_fees), and
 * admins and moderators read it through manager_courses().
 */
export const COURSE_PUBLIC_COLUMNS = 'id,name,duration,description,gst_inclusive,created_at,updated_at,category_id'

// The builder type of an untyped courses select (rows are loosely typed, as for students).
const untypedCoursesSelect = (client: SupabaseClient) => client.from('courses').select('*')
type CourseRowsQuery = ReturnType<typeof untypedCoursesSelect>

/**
 * Course rows as the caller may read them. With fees (admins and moderators) the rows come from
 * manager_courses(), which takes the same filters, sorting, paging, counts and embeds as the table
 * and returns nothing for anyone else. Without fees, '*' means every column except the fee.
 */
export function selectCourses(
  client: SupabaseClient,
  { withFees, columns = '*', count }: { withFees: boolean; columns?: string; count?: 'exact' },
): CourseRowsQuery {
  const options = count ? { count } : undefined
  const query = withFees
    ? client.rpc('manager_courses', {}, options).select(columns)
    : client.from('courses').select(columns.replace(/^\*(?=,|$)/, COURSE_PUBLIC_COLUMNS), options)
  return query as unknown as CourseRowsQuery
}
