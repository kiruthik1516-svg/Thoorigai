import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ChevronDown, ShieldCheck } from 'lucide-react'
import { brand } from '@/lib/brand'
import { codeFromInput } from '@/lib/verification/code'
import { VerifyChrome } from './VerifyChrome'
import { VerifyCodeForm } from './VerifyCodeForm'
import { QrScanner } from './QrScanner'

export const metadata: Metadata = {
  title: 'Verify a credential',
  description: `Check a certificate or invoice issued by ${brand.displayName}.`,
}

export default async function VerifyIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>
}) {
  const raw = (await searchParams).code
  const input = Array.isArray(raw) ? raw[0] : raw
  let error: string | undefined
  if (input !== undefined) {
    const code = codeFromInput(input)
    if (code) redirect(`/verify/${encodeURIComponent(code)}`)
    error = 'That does not look like a credential code. Check it and try again.'
  }

  return (
    <VerifyChrome>
      <div className="mx-auto max-w-xl rounded-[26px] border border-black/5 bg-white p-7 shadow-sm sm:p-10">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8f4ee] text-[#1b7a4b]">
          <ShieldCheck size={24} />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Verify a credential</h1>
        <div className="mt-2 text-sm text-[#64748b]">
          Scan the QR code printed on a {brand.displayName} certificate or invoice to check it is genuine.
        </div>
        <div className="mt-6">
          <QrScanner />
        </div>
        {/* For devices without a camera, a blocked camera, or a screen reader. Works without JavaScript. */}
        <details className="group mt-6 border-t border-black/5 pt-5" open={error !== undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-center gap-1.5 text-sm font-semibold text-[#1b7a4b] hover:underline [&::-webkit-details-marker]:hidden">
            Type the code instead
            <ChevronDown size={16} aria-hidden="true" className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-4">
            <VerifyCodeForm defaultValue={input ?? ''} error={error} />
          </div>
        </details>
      </div>
    </VerifyChrome>
  )
}
