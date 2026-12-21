import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { ValidationError } from '@/lib/http/errors'
import { MAX_SIGNATURE_PNG_BYTES, sanitizeSignaturePng } from '@/lib/security/png'
import { signatureDbError } from '@/lib/signature/api'
import { signatoryPeople, type AccountSignature, type Signatory } from '@/lib/signatories'
import type { Role } from '@/lib/types'

const adminOnly: readonly Role[] = ['admin']

const name = z
  .string()
  .max(100)
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Enter the person’s name.'))

// The picture is cleaned in the browser and sent as a PNG data URL (base64 is a third bigger than the file). It is
// left out when only the documents change.
const saveSchema = z.object({
  name,
  image: z
    .string()
    .max(MAX_SIGNATURE_PNG_BYTES * 2)
    .optional(),
  forInvoice: z.boolean(),
  forCertificate: z.boolean(),
})
const removeSchema = z.object({ name })

type AccountRow = {
  profile_id: string
  image: string
  for_invoice: boolean
  for_certificate: boolean
  for_log_sheet: boolean
  profiles: { full_name: string | null } | null
}

/**
 * Admin: the signatures kept by name, one entry for each person: people who do not sign in, and the older signatures
 * loaded for team members. Says who has an account and where their own signature now takes the place of this one.
 */
export const GET = withApi({ roles: adminOnly }, async ({ supabase }) => {
  const [older, saved, profiles] = await Promise.all([
    supabase!
      .from('signatories')
      .select('name, document, image')
      .order('document', { ascending: true })
      .order('position', { ascending: true }),
    supabase!
      .from('user_signatures')
      .select(
        'profile_id, image, for_invoice, for_certificate, for_log_sheet, profiles!user_signatures_profile_id_fkey!inner(full_name, disabled_at, removed_at)',
      )
      .eq('status', 'approved')
      .is('profiles.disabled_at', null)
      .is('profiles.removed_at', null),
    supabase!.from('profiles').select('full_name').is('disabled_at', null).is('removed_at', null),
  ])
  if (older.error) throw older.error
  if (saved.error) throw saved.error
  if (profiles.error) throw profiles.error

  const accounts: AccountSignature[] = ((saved.data ?? []) as unknown as AccountRow[])
    .filter((row) => row.profiles?.full_name?.trim())
    .map((row) => ({
      profileId: row.profile_id,
      name: row.profiles!.full_name!.trim(),
      image: row.image,
      forInvoice: row.for_invoice,
      forCertificate: row.for_certificate,
      forLogSheet: row.for_log_sheet,
    }))
  const accountNames = (profiles.data ?? [])
    .map((row: { full_name: string | null }) => row.full_name?.trim() ?? '')
    .filter(Boolean)

  return { people: signatoryPeople((older.data ?? []) as Signatory[], accounts, accountNames) }
})

/**
 * Admin: adds a person, replaces their picture, or changes the documents they sign. The picture is optional once the
 * person exists (then only the switches change). The browser did the cleaning; the server checks the file is a
 * well-formed signature PNG and rebuilds it from its picture data alone.
 */
export const PUT = withApi(
  { roles: adminOnly, body: saveSchema, recentMfa: true, userRateLimit: { limit: 20, window: '15 m' } },
  async ({ body, supabase }) => {
    let image: string | undefined
    if (body.image !== undefined) {
      const clean = sanitizeSignaturePng(body.image)
      if (!clean) throw new ValidationError('That is not a signature image we can use. Choose the picture again.')
      image = clean.image
    }

    // Left out when only the documents change: the function keeps the picture the person has.
    const { error } = await supabase!.rpc('save_signatory', {
      p_name: body.name,
      p_for_invoice: body.forInvoice,
      p_for_certificate: body.forCertificate,
      ...(image === undefined ? {} : { p_image: image }),
    })
    if (error) throw signatureDbError(error) ?? error
    return { saved: true }
  },
)

/** Admin: removes a person's signatures, on every document. */
export const DELETE = withApi(
  { roles: adminOnly, body: removeSchema, recentMfa: true, userRateLimit: { limit: 20, window: '15 m' } },
  async ({ body, supabase }) => {
    const { error } = await supabase!.rpc('remove_signatory', { p_name: body.name })
    if (error) throw signatureDbError(error) ?? error
    return { removed: true }
  },
)
