import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { withApi } from '@/lib/http/handler'
import { activeRoles } from '@/lib/auth/permissions'
import { ValidationError } from '@/lib/http/errors'
import { MAX_SIGNATURE_PNG_BYTES, sanitizeSignaturePng } from '@/lib/security/png'
import { OWN_SIGNATURE_COLUMNS, signatureDbError, toOwnSignature } from '@/lib/signature/api'

// The picture is cleaned in the browser (lib/signature/process.ts) and sent as a PNG data URL: base64 is a third
// bigger than the file. The body is only the picture, so the limit is about the picture.
const putSchema = z.object({ image: z.string().max(MAX_SIGNATURE_PNG_BYTES * 2) })

async function loadOwn(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from('user_signatures')
    .select(OWN_SIGNATURE_COLUMNS)
    .eq('profile_id', id)
    .maybeSingle()
  if (error) throw error
  return data ? toOwnSignature(data) : null
}

/** The signed-in person's own signature, or null. Row-level security lets a person read only their own here. */
export const GET = withApi({ roles: activeRoles }, async ({ supabase, user }) => ({
  signature: await loadOwn(supabase!, user!.id),
}))

/**
 * Saves the signed-in person's signature, replacing the one they had. The browser did the cleaning; the server
 * checks the file is a well-formed signature PNG and rebuilds it from its picture data alone. An admin's goes live at
 * once; anyone else's waits for an admin (the database decides, in save_my_signature).
 */
export const PUT = withApi(
  {
    roles: activeRoles,
    body: putSchema,
    recentMfa: true,
    userRateLimit: { limit: 10, window: '15 m' },
  },
  async ({ body, supabase, user }) => {
    const clean = sanitizeSignaturePng(body.image)
    if (!clean) throw new ValidationError('That is not a signature image we can use. Choose the picture again.')

    const { error } = await supabase!.rpc('save_my_signature', {
      p_image: clean.image,
      p_width: clean.width,
      p_height: clean.height,
    })
    if (error) throw signatureDbError(error) ?? error

    return { signature: await loadOwn(supabase!, user!.id) }
  },
)

/** Removes the signed-in person's signature. */
export const DELETE = withApi(
  { roles: activeRoles, recentMfa: true, userRateLimit: { limit: 10, window: '15 m' } },
  async ({ supabase, user }) => {
    const { error } = await supabase!.rpc('remove_signature', { p_profile_id: user!.id })
    if (error) throw signatureDbError(error) ?? error
    return { signature: null }
  },
)
