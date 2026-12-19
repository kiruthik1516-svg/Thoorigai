import { ThemeProvider } from '@/lib/ThemeContext'
import { QueryProvider } from '@/lib/query/QueryProvider'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { RecoveryLinkRedirect } from '@/components/auth/RecoveryLinkRedirect'
import { ZodClientConfig } from '@/components/ZodClientConfig'
// The dashboard and sign-in styles. Loads after app/globals.css (root layout), which the public pages get alone.
import '@/app/app.css'
import '@/modules/payments/invoice-paper.css'
import '@/modules/students/attendance-log.css'
// Dark theme for hard-coded Tailwind palette classes (generated: scripts/generate-dark-css.mjs).
import '@/app/dark.css'

/**
 * State and chrome for the signed-in app and the sign-in pages: theme settings, React Query, the top loading bar
 * and the password-recovery redirect. Kept out of the root layout so the public credential pages (/verify) do not
 * download or hydrate any of it.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        <ZodClientConfig />
        <RecoveryLinkRedirect />
        {children}
        <LoadingSpinner />
      </QueryProvider>
    </ThemeProvider>
  )
}
