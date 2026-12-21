import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/current-profile'
import { NamedSignatures } from '@/modules/settings/components/NamedSignatures'
import { SignatureApprovals } from '@/modules/settings/components/SignatureApprovals'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Signatures' }

export default async function SignaturesSettingsPage() {
  await requirePermission('signatures', 'manage')

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Signatures</h1>
        <p className="text-sm text-[var(--mute)] mt-1 max-w-2xl">
          Everyone saves their own signature in{' '}
          <Link href="/settings/user#signature" className="font-semibold text-[var(--g1)] hover:underline">
            User settings
          </Link>
          . Only admins approve one and choose the documents it may appear on.
        </p>
      </div>
      <SignatureApprovals />
      <NamedSignatures />
    </div>
  )
}
