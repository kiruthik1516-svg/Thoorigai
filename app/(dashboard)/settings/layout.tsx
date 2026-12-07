import type { ReactNode } from 'react'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { SettingsShell } from '@/modules/settings/components/SettingsShell'

/** Every settings page shares one menu, so the main sidebar needs a single "Settings" entry. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const profile = await getCurrentProfile()
  return <SettingsShell role={profile.role}>{children}</SettingsShell>
}
