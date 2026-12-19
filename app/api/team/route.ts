import { NextResponse } from 'next/server'
import { unexpectedApiError } from '@/lib/api-response'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { toTeam } from '@/lib/team'

/**
 * The people who work here (admins, moderators and staff who can sign in): id, name and role, for naming a mentor or
 * an authorized signatory on a document. Staff may read only their own profile row, so the database answers through
 * team_directory(), which returns nothing but those three fields and only to a signed-in team member.
 */
export const GET = withApi({ roles: rolesFor('students', 'read') }, async ({ supabase, user }) => {
  const { data, error } = await supabase!.rpc('team_directory')
  if (error) return unexpectedApiError(error, 'Failed to load the team')
  return NextResponse.json(
    { data: { people: toTeam(data ?? []), me: user!.id } },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
})
