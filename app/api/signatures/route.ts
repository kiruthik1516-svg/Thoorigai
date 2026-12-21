import { NextResponse } from 'next/server'
import { unexpectedApiError } from '@/lib/api-response'
import { withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { mergeSignatories, type AccountSignature, type Signatory } from '@/lib/signatories'

type SavedRow = {
  profile_id: string
  image: string
  for_invoice: boolean
  for_certificate: boolean
  for_log_sheet: boolean
  profiles: { full_name: string | null } | null
}

// The signature images printed on invoices, certificates and the attendance log sheet: the ones team members saved
// themselves and an admin approved (for the documents the admin chose), and the older ones loaded for people without
// an account. The database also limits who can read them.
export const GET = withApi({ roles: rolesFor('payments', 'read') }, async ({ supabase }) => {
  const [older, saved] = await Promise.all([
    supabase!.from('signatories').select('name, document, image').order('position', { ascending: true }),
    supabase!
      .from('user_signatures')
      .select(
        'profile_id, image, for_invoice, for_certificate, for_log_sheet, profiles!user_signatures_profile_id_fkey!inner(full_name, disabled_at, removed_at)',
      )
      .eq('status', 'approved')
      .is('profiles.disabled_at', null)
      .is('profiles.removed_at', null),
  ])
  if (older.error) return unexpectedApiError(older.error, 'Failed to load signatures')
  if (saved.error) return unexpectedApiError(saved.error, 'Failed to load signatures')

  const accounts: AccountSignature[] = ((saved.data ?? []) as unknown as SavedRow[])
    .filter((row) => row.profiles?.full_name?.trim())
    .map((row) => ({
      profileId: row.profile_id,
      name: row.profiles!.full_name!.trim(),
      image: row.image,
      forInvoice: row.for_invoice,
      forCertificate: row.for_certificate,
      forLogSheet: row.for_log_sheet,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.profileId.localeCompare(b.profileId))

  const data = mergeSignatories((older.data ?? []) as Signatory[], accounts)
  return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } })
})
