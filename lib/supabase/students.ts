import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Every students column a signed-in user may read from the table. Fees (total, paid, status) are
 * not among them: the database hides them (20261211120000_hide_fees_from_staff), and admins and
 * moderators read them through manager_students().
 */
export const STUDENT_PUBLIC_COLUMNS =
  'id,register_id,name,course,batch,batch_start_date,batch_end_date,class_days,phone,created_at,updated_at,gender,dob,alt_phone,marital_status,email,country,state,city,area,lead_source,comments,knowledge_tags'

// The builder type of an untyped students select (rows are loosely typed, as before).
const untypedStudentsSelect = (client: SupabaseClient) => client.from('students').select('*')
type StudentRowsQuery = ReturnType<typeof untypedStudentsSelect>

/**
 * Student rows as the caller may read them. With fees (admins and moderators) the rows come from
 * manager_students(), which takes the same filters, sorting, paging and counts as the table and
 * returns nothing for anyone else. Without fees, '*' means every column except the fee columns.
 */
export function selectStudents(
  client: SupabaseClient,
  { withFees, columns = '*', count }: { withFees: boolean; columns?: string; count?: 'exact' },
): StudentRowsQuery {
  const options = count ? { count } : undefined
  const query = withFees
    ? client.rpc('manager_students', {}, options).select(columns)
    : client.from('students').select(columns === '*' ? STUDENT_PUBLIC_COLUMNS : columns, options)
  return query as unknown as StudentRowsQuery
}
