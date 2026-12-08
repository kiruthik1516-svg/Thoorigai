import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { DashboardShell } from '@/modules/dashboard/components/DashboardShell'
import { AppProviders } from '@/components/AppProviders'
import { SIDEBAR_COOKIE, parseSidebarCollapsed } from '@/lib/sidebar-preference'

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const profile = await getCurrentProfile()
  const initialCollapsed = parseSidebarCollapsed((await cookies()).get(SIDEBAR_COOKIE)?.value)
  return (
    <AppProviders>
      <DashboardShell role={profile.role} initialCollapsed={initialCollapsed}>
        {children}
      </DashboardShell>
    </AppProviders>
  )
}
