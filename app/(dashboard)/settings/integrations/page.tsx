import { requirePermission } from '@/lib/auth/current-profile'
import { getGoogleConnection } from '@/modules/integrations/google/service'
import { googleRedirectUri, isGoogleConfigured } from '@/modules/integrations/google/config'
import { googleOutcome } from '@/modules/integrations/outcomes'
import { GoogleConnectionCard } from '@/modules/integrations/components/GoogleConnectionCard'

export const dynamic = 'force-dynamic'

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requirePermission('integrations', 'manage')
  const sp = await searchParams
  const connection = await getGoogleConnection()

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Google account</h1>
        <p className="text-sm text-[var(--mute)] mt-1">
          The academy’s master Google account, used for course files in Drive and quiz results from Forms.
        </p>
      </div>
      <GoogleConnectionCard
        connection={connection}
        configured={isGoogleConfigured()}
        redirectUri={googleRedirectUri()}
        outcome={googleOutcome(sp.google)}
      />
    </div>
  )
}
