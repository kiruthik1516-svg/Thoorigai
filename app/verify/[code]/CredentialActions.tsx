'use client'

import { useState } from 'react'
import { Check, Link2, Printer } from 'lucide-react'

/** LinkedIn's "in" mark (lucide no longer ships brand icons). */
function LinkedInMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  )
}

/** Screen readers announce that a link leaves this tab (WCAG 3.2.5). */
function NewTab() {
  return <span className="sr-only"> (opens in a new tab)</span>
}

type Props = {
  url: string
  /** Certificates only: LinkedIn's share dialog. An invoice is not something to post. */
  shareUrl?: string
  /** Certificates only: LinkedIn's prefilled "Add licence or certification" form. */
  addToProfileUrl?: string
  /** The certificate's skills: LinkedIn's link cannot fill them, so they are listed for the holder to add. */
  skills?: string[]
}

const button =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full [&_svg]:shrink-0 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--g1)]'

/** Copies the link, and says so for a moment. Where the clipboard is refused, offers the link to copy by hand. */
function useCopy(url: string) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return { copied, copy }
}

/** The page's own address, written out: clicking it copies it. */
export function VerificationLink({ url }: { url: string }) {
  const { copied, copy } = useCopy(url)

  return (
    <div className="text-[11px] text-[#64748b] break-all">
      Verification link:{' '}
      <button
        type="button"
        onClick={() => void copy()}
        title="Click to copy"
        className="cursor-pointer rounded text-left hover:text-[#0f172a] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--g1)]"
      >
        <span className="sr-only">Copy verification link </span>
        <span className="font-mono">{url}</span>
      </button>
      <span aria-live="polite" className="ml-1.5 font-semibold text-[#14532d]">
        {copied ? 'Copied' : ''}
      </span>
    </div>
  )
}

/** Copy, share and print controls for a public credential page. Hidden when printing. */
export function CredentialActions({ url, shareUrl, addToProfileUrl, skills = [] }: Props) {
  const { copied, copy } = useCopy(url)

  return (
    <div className="flex flex-col gap-2.5 text-xs font-semibold print:hidden">
      {addToProfileUrl && (
        <a
          href={addToProfileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button} bg-[#0a66c2] text-white hover:bg-[#004182]`}
        >
          <LinkedInMark size={15} />
          Add to LinkedIn profile
          <NewTab />
        </a>
      )}
      {addToProfileUrl && skills.length > 0 && (
        <div className="text-center text-[11px] font-normal text-[#475569]">
          Add these skills on LinkedIn: <span className="font-semibold text-[#0f172a]">{skills.join(', ')}</span>
        </div>
      )}
      <div className={`grid grid-cols-1 gap-2 ${shareUrl ? 'min-[380px]:grid-cols-3' : 'min-[380px]:grid-cols-2'}`}>
        {shareUrl && (
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
          >
            <LinkedInMark />
            Share
            <span className="sr-only"> on LinkedIn</span>
            <NewTab />
          </a>
        )}
        <button
          type="button"
          onClick={() => void copy()}
          className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
          aria-live="polite"
        >
          {copied ? <Check size={14} /> : <Link2 size={14} />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          title="Print, or choose Save as PDF in the print dialog"
          className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
        >
          <Printer size={14} />
          Print
        </button>
      </div>
    </div>
  )
}
