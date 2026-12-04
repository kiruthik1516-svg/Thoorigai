import type { Metadata } from 'next'
import {
  BadgeCheck,
  CalendarDays,
  Clock3,
  FileCheck2,
  Hash,
  Landmark,
  ShieldAlert,
  ShieldX,
  UserRound,
} from 'lucide-react'
import { brand } from '@/lib/brand'
import {
  type Credential,
  credentialUrl,
  formatCredentialDate,
  formatRupees,
  linkedInAddToProfileUrl,
  linkedInShareUrl,
} from '@/lib/verification/credential'
import { lookupCredential } from '@/lib/verification/lookup'
import { VerifyChrome } from '../VerifyChrome'
import { VerifyCodeForm } from '../VerifyCodeForm'
import { CredentialActions } from './CredentialActions'

type Params = { params: Promise<{ code: string }> }
type Valid = Extract<Credential, { status: 'valid' }>

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params
  const credential = await lookupCredential(code)
  if (credential.status !== 'valid') {
    return { title: 'Credential not verified', robots: { index: false, follow: false } }
  }

  const what = credential.kind === 'certificate' ? credential.courseName || 'Certificate' : 'Invoice'
  const title =
    credential.kind === 'certificate'
      ? `${credential.holderName} — ${what}`
      : `Invoice ${credential.invoiceNumber ?? ''} — ${credential.holderName}`.trim()
  const description =
    credential.kind === 'certificate'
      ? `Verified certificate issued to ${credential.holderName} by ${credential.issuerName} on ${formatCredentialDate(credential.issueDate)}.`
      : `Verified invoice issued by ${credential.issuerName} on ${formatCredentialDate(credential.issueDate)}.`
  const url = credentialUrl(credential.code)

  return {
    // The share image must resolve on the public verify domain, which can differ from the app's own URL.
    metadataBase: new URL(brand.verifyBaseUrl),
    title,
    description,
    alternates: { canonical: url },
    // Shared on LinkedIn and resumes, but kept out of search engines so names are not indexed.
    robots: { index: false, follow: false },
    openGraph: { type: 'website', url, title, description, siteName: credential.issuerName },
    twitter: { card: 'summary_large_image', title, description },
  }
}

function Detail({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <span className="mt-0.5 text-[#64748b]">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold break-words">{children}</dd>
      </div>
    </div>
  )
}

function VerifiedBanner({ kind, issuerName }: { kind: Valid['kind']; issuerName: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#b7dcc7] bg-[#e8f4ee] p-4 text-[#14532d]">
      <BadgeCheck size={22} className="shrink-0 text-[#1b7a4b]" />
      <div>
        <div className="text-sm font-bold">{kind === 'certificate' ? 'Verified certificate' : 'Verified invoice'}</div>
        <div className="text-xs">
          This {kind} was issued by {issuerName} and is valid. Checked {formatCredentialDate(todayIso())}.
        </div>
      </div>
    </div>
  )
}

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

/** A rendering of the certificate itself, like the preview other credential platforms show. */
function CertificateFace({ credential }: { credential: Valid }) {
  return (
    <div className="relative overflow-hidden rounded-[22px] border border-black/5 bg-white p-2.5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.35)]">
      <div className="relative flex aspect-[1.414] flex-col items-center justify-center rounded-[16px] border-2 border-[#1f7d52]/25 bg-[radial-gradient(circle_at_top,#f1f8f4,white_60%)] px-6 py-8 text-center">
        <div className="absolute inset-2.5 rounded-[12px] border border-[#1f7d52]/15" aria-hidden="true" />
        <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#1f7d52]">{credential.issuerName}</div>
        <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#64748b]">
          Certificate of completion
        </div>
        <div className="mt-4 text-[11px] text-[#64748b]">This certifies that</div>
        <div className="mt-1 font-serif text-2xl font-bold text-[#0f172a] sm:text-3xl">{credential.holderName}</div>
        <div className="mt-3 text-[11px] text-[#64748b]">has successfully completed</div>
        <div className="mt-1 text-base font-bold text-[#0f172a] sm:text-lg">
          {credential.courseName ?? 'the course'}
        </div>
        <div className="mt-6 flex items-center gap-2 text-[10px] font-semibold text-[#64748b]">
          <BadgeCheck size={14} className="text-[#1b7a4b]" />
          Issued {formatCredentialDate(credential.issueDate)}
          {credential.credentialId && <span className="font-mono">· {credential.credentialId}</span>}
        </div>
      </div>
    </div>
  )
}

function CertificateView({ credential }: { credential: Valid }) {
  const url = credentialUrl(credential.code)
  const period =
    credential.startDate && credential.endDate
      ? `${formatCredentialDate(credential.startDate)} – ${formatCredentialDate(credential.endDate)}`
      : null

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-start">
      <div className="space-y-5">
        <CertificateFace credential={credential} />
        {credential.skills.length > 0 && (
          <section aria-labelledby="skills-heading" className="rounded-[22px] border border-black/5 bg-white p-6">
            <h2 id="skills-heading" className="text-sm font-bold">
              Skills
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {credential.skills.map((skill) => (
                <li key={skill} className="rounded-full bg-[#eef2f0] px-3 py-1 text-xs font-semibold text-[#334155]">
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-5 rounded-[22px] border border-black/5 bg-white p-6 sm:p-7">
        <VerifiedBanner kind="certificate" issuerName={credential.issuerName} />
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">{credential.courseName ?? 'Certificate'}</h1>
          <div className="mt-1 text-sm text-[#64748b]">Issued to {credential.holderName}</div>
        </div>
        <dl className="divide-y divide-black/5 border-y border-black/5">
          <Detail icon={<UserRound size={16} />} label="Issued to">
            {credential.holderName}
          </Detail>
          <Detail icon={<Landmark size={16} />} label="Issued by">
            {credential.issuerName}
          </Detail>
          <Detail icon={<CalendarDays size={16} />} label="Issue date">
            {formatCredentialDate(credential.issueDate)}
          </Detail>
          {period && (
            <Detail icon={<Clock3 size={16} />} label="Course period">
              {period}
            </Detail>
          )}
          {credential.credentialId && (
            <Detail icon={<Hash size={16} />} label="Credential ID">
              <span className="font-mono">{credential.credentialId}</span>
            </Detail>
          )}
        </dl>
        <CredentialActions
          url={url}
          shareUrl={linkedInShareUrl(credential.code)}
          addToProfileUrl={linkedInAddToProfileUrl(credential)}
        />
        <div className="text-[11px] text-[#64748b] break-all">
          Verification link: <span className="font-mono">{url}</span>
        </div>
      </aside>
    </div>
  )
}

function InvoiceView({ credential }: { credential: Valid }) {
  const url = credentialUrl(credential.code)
  return (
    <div className="mx-auto max-w-xl space-y-5 rounded-[22px] border border-black/5 bg-white p-6 sm:p-8">
      <VerifiedBanner kind="invoice" issuerName={credential.issuerName} />
      <div>
        <h1 className="text-xl font-extrabold tracking-tight">
          Invoice <span className="font-mono">{credential.invoiceNumber ?? ''}</span>
        </h1>
        <div className="mt-1 text-sm text-[#64748b]">
          Compare these details with the invoice you were given. If any differ, the document has been altered.
        </div>
      </div>
      <dl className="divide-y divide-black/5 border-y border-black/5">
        <Detail icon={<UserRound size={16} />} label="Billed to">
          {credential.holderName}
        </Detail>
        {credential.courseName && (
          <Detail icon={<FileCheck2 size={16} />} label="For">
            {credential.courseName}
          </Detail>
        )}
        <Detail icon={<CalendarDays size={16} />} label="Invoice date">
          {formatCredentialDate(credential.issueDate)}
        </Detail>
        {credential.amountPaise !== null && (
          <Detail icon={<Hash size={16} />} label="Amount paid (incl. GST)">
            {formatRupees(credential.amountPaise)}
          </Detail>
        )}
        <Detail icon={<Landmark size={16} />} label="Issued by">
          {credential.issuerName}
        </Detail>
      </dl>
      <CredentialActions url={url} shareUrl={linkedInShareUrl(credential.code)} />
    </div>
  )
}

function NotVerified({ code }: { code: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-[26px] border border-black/5 bg-white p-7 sm:p-10">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
        <ShieldX size={24} />
      </div>
      <h1 className="text-2xl font-extrabold tracking-tight">We couldn&apos;t verify this credential</h1>
      <div className="mt-2 text-sm text-[#64748b]">
        No valid {brand.displayName} certificate or invoice matches this code. The code may have been mistyped, or the
        credential may have been withdrawn.
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-[#64748b]">
        <li>Check the code against the document, or scan its QR code again.</li>
        <li>
          Still stuck? Write to{' '}
          <a className="underline" href={`mailto:${brand.supportEmail}`}>
            {brand.supportEmail}
          </a>{' '}
          with the code.
        </li>
      </ul>
      <div className="mt-6">
        <VerifyCodeForm defaultValue={code} />
      </div>
    </div>
  )
}

function Unavailable() {
  return (
    <div className="mx-auto max-w-xl rounded-[26px] border border-black/5 bg-white p-7 sm:p-10">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
        <ShieldAlert size={24} />
      </div>
      <h1 className="text-2xl font-extrabold tracking-tight">Verification is temporarily unavailable</h1>
      <div className="mt-2 text-sm text-[#64748b]">
        We could not reach the records just now. This says nothing about whether the credential is valid. Please reload
        the page in a minute.
      </div>
    </div>
  )
}

export default async function VerificationPage({ params }: Params) {
  const { code } = await params
  const credential = await lookupCredential(code)
  let typed = code
  try {
    typed = decodeURIComponent(code)
  } catch {
    // Show the raw segment.
  }

  return (
    <VerifyChrome>
      {credential.status === 'unavailable' ? (
        <Unavailable />
      ) : credential.status === 'invalid' ? (
        <NotVerified code={typed.slice(0, 128)} />
      ) : credential.kind === 'certificate' ? (
        <CertificateView credential={credential} />
      ) : (
        <InvoiceView credential={credential} />
      )}
    </VerifyChrome>
  )
}
