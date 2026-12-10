import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { createClient } from '@/lib/supabase/server'
import { UserRoles } from '@/modules/shared/components/UserRoles'
import type { Role, UserContactDetails, UserMetadata } from '@/lib/types'
import { jsonObject } from '@/lib/supabase/relations'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Users and roles' }

export default async function UsersSettingsPage({ searchParams }: { searchParams?: Promise<{ filter?: string }> }) {
  const params = await searchParams
  const profile = await requirePermission('users', 'read')
  const supabase = await createClient()
  let userRows: Array<{
    id: string
    full_name: string | null
    role: string
    created_at: string | null
    contact_details?: unknown
    metadata?: unknown
    disabled_at?: string | null
  }> = []

  const { data: users, error } = await supabase
    .from('profiles')
    .select('id,full_name,role,created_at,contact_details,metadata,disabled_at')
    .is('removed_at', null)
    .order('full_name')
    .limit(500)

  if (error) {
    const fallback = await supabase
      .from('profiles')
      .select('id,full_name,role,created_at')
      .is('removed_at', null)
      .order('full_name')
      .limit(500)
    if (fallback.error) throw fallback.error
    userRows = fallback.data ?? []
  } else {
    userRows = users ?? []
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Users and roles</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            {profile.role === 'admin'
              ? 'Review app access. Role changes are recorded in the audit log.'
              : 'Invite, approve and manage staff accounts. Changes are recorded in the audit log.'}
          </p>
        </div>
      </div>
      <UserRoles
        users={userRows.map((user) => ({
          id: String(user.id),
          full_name: user.full_name,
          role: user.role as Role,
          created_at: user.created_at,
          contact_details: jsonObject(user.contact_details) as UserContactDetails,
          metadata: jsonObject(user.metadata) as UserMetadata,
          disabled_at: user.disabled_at ?? null,
        }))}
        currentUserId={profile.id}
        actorRole={profile.role}
        initialFilter={params?.filter}
      />
    </div>
  )
}
