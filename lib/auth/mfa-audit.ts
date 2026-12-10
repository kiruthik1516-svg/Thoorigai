import 'server-only'
import { getSupabaseAdminClient } from '@/lib/supabase/admin'

/** Records an authenticator being set up or reset in the audit log. Returns false if it could not be written. */
export async function recordMfaEvent(
  event: 'mfa_enrolled' | 'mfa_reset',
  { userId, actorId, requestId }: { userId: string; actorId: string; requestId: string },
): Promise<boolean> {
  const { error } = await getSupabaseAdminClient(requestId, actorId).from('audit_log').insert({
    table_name: 'auth.users',
    record_id: userId,
    action: 'update',
    changed_by: actorId,
    old_values: null,
    new_values: { event },
  })
  return !error
}
