import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { normalizeName } from '@/lib/signatories'
import { OWN_SIGNATURE_COLUMNS, signatureDbError, toOwnSignature, type ReviewedSignature } from '@/lib/signature/api'
import type { Role } from '@/lib/types'

const adminOnly: readonly Role[] = ['admin']

const approveSchema = z.object({
  profileId: z.guid(),
  forInvoice: z.boolean(),
  forCertificate: z.boolean(),
  forLogSheet: z.boolean(),
})
const removeSchema = z.object({ profileId: z.guid() })

type Row = Parameters<typeof toOwnSignature>[0] & {
  profile_id: string
  profiles: { full_name: string | null; role: string } | null
}

/**
 * Admin: every signature team members have saved, waiting ones first, with the documents each may appear on. The
 * accounts that were disabled or removed are left out.
 */
export const GET = withApi({ roles: adminOnly }, async ({ supabase }) => {
  const [saved, older] = await Promise.all([
    supabase!
      .from('user_signatures')
      .select(
        `profile_id, ${OWN_SIGNATURE_COLUMNS}, profiles!user_signatures_profile_id_fkey!inner(full_name, role, disabled_at, removed_at)`,
      )
      .is('profiles.disabled_at', null)
      .is('profiles.removed_at', null),
    supabase!.from('signatories').select('name, document'),
  ])
  if (saved.error) throw saved.error
  if (older.error) throw older.error

  const olderDocuments = (name: string) =>
    (older.data ?? [])
      .filter((s: { name: string; document: string }) => normalizeName(s.name) === normalizeName(name))
      .map((s: { document: string }) => s.document)

  const signatures: ReviewedSignature[] = ((saved.data ?? []) as unknown as Row[])
    .map((row) => {
      const name = row.profiles?.full_name?.trim() || 'Unnamed'
      return {
        ...toOwnSignature(row),
        profileId: row.profile_id,
        name,
        role: row.profiles?.role ?? 'staff',
        olderDocuments: olderDocuments(name),
      }
    })
    .sort(
      (a, b) =>
        Number(a.status === 'approved') - Number(b.status === 'approved') ||
        a.name.localeCompare(b.name) ||
        a.profileId.localeCompare(b.profileId),
    )

  return { signatures }
})

/**
 * Admin: approves a signature that is waiting, or changes the documents an approved one may appear on. The same
 * call does both: the document switches are the whole decision.
 */
export const PATCH = withApi(
  { roles: adminOnly, body: approveSchema, recentMfa: true, userRateLimit: { limit: 30, window: '1 m' } },
  async ({ body, supabase }) => {
    const { error } = await supabase!.rpc('approve_signature', {
      p_profile_id: body.profileId,
      p_for_invoice: body.forInvoice,
      p_for_certificate: body.forCertificate,
      p_for_log_sheet: body.forLogSheet,
    })
    if (error) throw signatureDbError(error) ?? error
    return { approved: true }
  },
)

/** Admin: removes a team member's signature (this is how one is turned down). They can save another. */
export const DELETE = withApi(
  { roles: adminOnly, body: removeSchema, recentMfa: true, userRateLimit: { limit: 30, window: '1 m' } },
  async ({ body, supabase }) => {
    const { error } = await supabase!.rpc('remove_signature', { p_profile_id: body.profileId })
    if (error) throw signatureDbError(error) ?? error
    return { removed: true }
  },
)
