import { NextResponse } from 'next/server'
import { unexpectedApiError } from '@/lib/api-response'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'

// The signature images printed on invoices and certificates; the database also limits who can read them.
export const GET = withApi({ roles: rolesFor('payments', 'read') }, async ({ supabase }) => {
  const { data, error } = await supabase!
    .from('signatories')
    .select('name, document, image')
    .order('position', { ascending: true })
  if (error) return unexpectedApiError(error, 'Failed to load signatures')
  return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } })
})
