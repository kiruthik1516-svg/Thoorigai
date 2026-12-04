import localFont from 'next/font/local'
import { Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import type { Metadata, Viewport } from 'next'
import { connection } from 'next/server'
import { headers } from 'next/headers'
import { brand, brandCssVariables } from '@/lib/brand'
import { ThemeProvider } from '@/lib/ThemeContext'
import './globals.css'
import { QueryProvider } from '@/lib/query/QueryProvider'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { NonceProvider } from '@/components/NonceProvider'
import { RecoveryLinkRedirect } from '@/components/auth/RecoveryLinkRedirect'
import { certificateFonts } from '@/modules/certificates/fonts'

const outfit = localFont({
  src: '../public/fonts/outfit-latin-variable.woff2',
  variable: '--font-outfit-local',
  display: 'swap',
  weight: '100 900',
})

// F-25: self-hosted at build time. The old Google Fonts @import was blocked by the CSP on every page.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta-local',
  display: 'swap',
})

const inter = localFont({
  src: '../public/fonts/inter-latin-variable.woff2',
  variable: '--font-inter-local',
  display: 'swap',
  weight: '100 900',
})

export const metadata: Metadata = {
  metadataBase: new URL(brand.websiteUrl),
  title: {
    default: brand.displayName,
    template: `%s | ${brand.displayName}`,
  },
  description: `Student, payment, invoice, course, and certificate administration for ${brand.displayName}.`,
  applicationName: brand.displayName,
  openGraph: {
    title: brand.displayName,
    description: `Internal administration for ${brand.displayName}.`,
    siteName: brand.displayName,
    type: 'website',
    url: brand.websiteUrl,
    images: [{ url: brand.logoPath, alt: brand.displayName }],
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: brand.theme.colors.navy,
  // Lets the layout use the full screen on notched phones; the header and bottom bars pad by env(safe-area-inset-*).
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection()
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const brandVariables = Object.entries(brandCssVariables)
    .map(([name, value]) => `${name}:${value}`)
    .join(';')

  return (
    <html
      lang="en"
      className={`${outfit.variable} ${inter.variable} ${jakarta.variable} ${certificateFonts}`}
      data-theme="light"
    >
      <head>
        <style nonce={nonce}>{`:root{${brandVariables}}`}</style>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('thoorigai_theme')||'light';document.documentElement.setAttribute('data-theme',t);var a=localStorage.getItem('thoorigai_accent');if(a){document.documentElement.style.setProperty('--g1',a);}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="antialiased">
        <NonceProvider nonce={nonce}>
          <ThemeProvider>
            <QueryProvider>
              <RecoveryLinkRedirect />
              {children}
              <LoadingSpinner />
            </QueryProvider>
          </ThemeProvider>
        </NonceProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
