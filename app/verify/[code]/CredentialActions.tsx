'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Download, Link2, Mail, MessageCircle, MoreHorizontal, Printer, Share2 } from 'lucide-react'
import { downloadCertificate } from './download-certificate'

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
  /** The sentence sent along with the link from the Share menu. */
  shareMessage?: string
  /** Certificates only: LinkedIn's prefilled "Add licence or certification" form. */
  addToProfileUrl?: string
  /** The certificate's skills: LinkedIn's link cannot fill them, so they are listed for the holder to add. */
  skills?: string[]
  /** Certificates only: the file name to save it under. Without one (an invoice), the page offers printing. */
  downloadName?: string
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

const menuItem =
  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--ink)] cursor-pointer hover:bg-[var(--panel)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--g1)]'

/** "Share" opens the places the certificate can be sent to, each with the message and link filled in. */
function ShareMenu({ url, linkedInUrl, message }: { url: string; linkedInUrl: string; message: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const text = `${message} Verify it here: ${url}`

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      root.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  // The device's own share sheet, where the browser has one. Closing it without sharing is not an error.
  const shareWithDevice = () => {
    setOpen(false)
    void navigator.share({ text: message, url }).catch(() => {})
  }
  // Choosing a place to send it closes the menu.
  const close = () => setOpen(false)

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        className={`${button} w-full border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
      >
        <Share2 size={14} />
        Share
      </button>
      {open && (
        <ul className="absolute left-0 top-full z-10 mt-1.5 w-44 rounded-2xl border border-[var(--border)] bg-white p-1.5 shadow-lg">
          <li>
            <a href={linkedInUrl} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={close}>
              <LinkedInMark />
              LinkedIn
              <NewTab />
            </a>
          </li>
          <li>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={menuItem}
              onClick={close}
            >
              <MessageCircle size={14} />
              WhatsApp
              <NewTab />
            </a>
          </li>
          <li>
            <a
              href={`mailto:?subject=${encodeURIComponent(message)}&body=${encodeURIComponent(text)}`}
              className={menuItem}
              onClick={close}
            >
              <Mail size={14} />
              Email
            </a>
          </li>
          {typeof navigator.share === 'function' && (
            <li>
              <button type="button" onClick={shareWithDevice} className={menuItem}>
                <MoreHorizontal size={14} />
                More apps
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

/** Copy, share and print controls for a public credential page. Hidden when printing. */
export function CredentialActions(props: Props) {
  const { url, shareUrl, shareMessage = 'My certificate.', addToProfileUrl, skills = [], downloadName } = props
  const { copied, copy } = useCopy(url)
  // Once LinkedIn has been opened, say what is left to do there.
  const [adding, setAdding] = useState(false)
  const [preparing, setPreparing] = useState(false)

  const download = async (fileName: string) => {
    const certificate = document.querySelector<HTMLElement>('.verify-cert-stage .ttk-certificate')
    setPreparing(true)
    try {
      if (!certificate) throw new Error('No certificate on the page')
      await downloadCertificate(certificate, fileName)
    } catch {
      // The print dialog can still save it as a PDF.
      window.print()
    } finally {
      setPreparing(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5 text-xs font-semibold print:hidden">
      {addToProfileUrl && (
        <a
          href={addToProfileUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setAdding(true)}
          className={`${button} bg-[#0a66c2] text-white hover:bg-[#004182]`}
        >
          <LinkedInMark size={15} />
          Add to LinkedIn profile
          <NewTab />
        </a>
      )}
      {addToProfileUrl && (
        <div aria-live="polite" className="text-center text-[11px] font-normal text-[#475569]">
          {adding ? (
            <>
              To finish on LinkedIn: add the skills{' '}
              <span className="font-semibold text-[#0f172a]">{skills.join(', ')}</span>, upload the PDF from Download
              under Media, then Save.
            </>
          ) : (
            <>
              Add these skills on LinkedIn: <span className="font-semibold text-[#0f172a]">{skills.join(', ')}</span>
            </>
          )}
        </div>
      )}
      <div className={`grid grid-cols-1 gap-2 ${shareUrl ? 'min-[380px]:grid-cols-3' : 'min-[380px]:grid-cols-2'}`}>
        {shareUrl && <ShareMenu url={url} linkedInUrl={shareUrl} message={shareMessage} />}
        <button
          type="button"
          onClick={() => void copy()}
          className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
          aria-live="polite"
        >
          {copied ? <Check size={14} /> : <Link2 size={14} />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {downloadName ? (
          <button
            type="button"
            onClick={() => void download(downloadName)}
            disabled={preparing}
            title="Download the certificate as a PDF"
            className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)] disabled:cursor-wait disabled:opacity-60`}
          >
            <Download size={14} />
            {preparing ? 'Preparing…' : 'Download'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => window.print()}
            title="Print, or choose Save as PDF in the print dialog"
            className={`${button} border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--panel)]`}
          >
            <Printer size={14} />
            Print
          </button>
        )}
      </div>
    </div>
  )
}
