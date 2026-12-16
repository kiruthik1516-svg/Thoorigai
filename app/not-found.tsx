import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { brand } from '@/lib/brand'

export const metadata: Metadata = { title: 'Page not found' }

/**
 * Any URL that matches no route, signed in or not. It renders in the root layout only (no app shell), so it uses
 * Tailwind classes from globals.css, not the dashboard's app.css. Records that don't exist inside the dashboard use
 * app/(dashboard)/not-found.tsx instead.
 */
export default function NotFound() {
  return (
    <main className="flex h-dvh items-center justify-center overflow-y-auto bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <Image
          src={brand.logoPath}
          alt=""
          width={56}
          height={56}
          className="logo-plate mx-auto mb-4 h-14 w-14 rounded-2xl p-1"
        />
        <p className="text-xs font-bold tracking-widest text-emerald-700 uppercase">Error 404</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The link may be mistyped, or the page has moved. Check the address, or use one of these:
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            Go to the dashboard
          </Link>
          <Link
            href="/verify"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            Verify a credential
          </Link>
        </div>
        <p className="mt-6 text-xs text-slate-500">{brand.displayName}</p>
      </div>
    </main>
  )
}
