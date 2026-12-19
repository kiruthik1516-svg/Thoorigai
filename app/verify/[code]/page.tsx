import type { Metadata } from 'next'
import {
  BadgeCheck,
  CalendarDays,
  Clock3,
  FileCheck2,
  Hash,
  IndianRupee,
  Landmark,
  ShieldAlert,
  ShieldX,
  Sparkles,
  UserRound,
} from 'lucide-react'
import Image from 'next/image'
import { brand } from '@/lib/brand'
import {
  type Credential,
  credentialUrl,
  formatCredentialDate,
  formatRupees,
  linkedInAddToProfileUrl,
  linkedInShareUrl,
} from '@/lib/verification/credential'
import { lookupCredential, lookupInvoiceSheet } from '@/lib/verification/lookup'
import { CertificateArtwork, DEFAULT_CERTIFICATE_SKILLS } from '@/modules/certificates/components/CertificateArtwork'
import { CERTIFICATE_QR_OPTIONS } from '@/modules/certificates/qr'
import { VerifyChrome } from '../VerifyChrome'
import { VerifyCodeForm } from '../VerifyCodeForm'
import { InvoiceCopy } from '@/modules/payments/components/InvoiceCopy'
import { CredentialActions, VerificationLink } from './CredentialActions'
import { pdfFileName } from './download-certificate'
import { DocumentStage } from './DocumentStage'
import '@/modules/payments/invoice-paper.css'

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

function Detail({
  icon,
  label,
  wide,
  children,
}: {
  icon: React.ReactNode
  label: string
  /** A long value (a course name, a period): takes the whole row when the details sit in two columns. */
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    // A <div> inside a <dl> may hold only <dt> and <dd>, so the icon sits inside the <dt>, pulled into the gutter.
    <div className="relative min-w-0 py-3 pl-7" data-wide={wide ? '' : undefined}>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
        <span className="absolute left-0 top-3.5 text-[#64748b]">{icon}</span>
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-semibold break-words">{children}</dd>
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

// Muted text here is #475569, not the page's #64748b: on this tinted card #64748b falls just under 4.5:1.
function IssuerCard({ issuerName }: { issuerName: string }) {
  return (
    <section aria-labelledby="issuer-heading" className="rounded-2xl bg-[#f6f8f7] p-4">
      <h2 id="issuer-heading" className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
        About the issuer
      </h2>
      <div className="mt-3 flex items-center gap-3">
        <Image
          src={brand.logoPath}
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-1"
        />
        <div className="min-w-0">
          <div className="text-sm font-bold">{issuerName}</div>
          <div className="text-xs text-[#475569]">
            {brand.legalName} · {brand.tagline}
          </div>
        </div>
      </div>
      <div className="mt-3 text-xs text-[#475569]">
        Questions about this credential:{' '}
        <a className="font-semibold text-[#0f172a] underline" href={`mailto:${brand.supportEmail}`}>
          {brand.supportEmail}
        </a>
      </div>
    </section>
  )
}

/** The verification QR printed on the certificate, pointing back at this page. */
async function verificationQr(url: string): Promise<string | null> {
  try {
    const QRCode = (await import('qrcode')).default
    return await QRCode.toDataURL(url, CERTIFICATE_QR_OPTIONS)
  } catch {
    return null
  }
}

async function CertificateView({ credential }: { credential: Valid }) {
  const url = credentialUrl(credential.code)
  const qrCode = await verificationQr(url)
  const period =
    credential.startDate && credential.endDate
      ? `${formatCredentialDate(credential.startDate)} – ${formatCredentialDate(credential.endDate)}`
      : null

  return (
    // One banner: first on narrow screens, top of the right-hand column from lg up (the certificate spans both rows).
    <div className="verify-cert mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1.35fr_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
      <div className="lg:col-start-2 lg:row-start-1">
        <VerifiedBanner kind="certificate" issuerName={credential.issuerName} />
      </div>
      <div className="verify-cert-stage lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {/* Scale guesses: the stage is the viewport less the page padding, about 547px in two columns. */}
        <DocumentStage
          width={620}
          height={877}
          maxWidth={620}
          scaleGuess="[--cert-scale:0.516] min-[390px]:[--cert-scale:0.565] min-[414px]:[--cert-scale:0.6] min-[480px]:[--cert-scale:0.71] sm:[--cert-scale:0.967] min-[660px]:[--cert-scale:1] lg:[--cert-scale:0.88]"
          label={`Certificate of completion for ${credential.courseName ?? 'the course'}, awarded to ${credential.holderName}`}
        >
          <CertificateArtwork
            studentName={credential.holderName}
            courseName={credential.courseName ?? ''}
            startDate={credential.startDate}
            endDate={credential.endDate}
            issueDate={credential.issueDate}
            certificateId={credential.credentialId ?? '—'}
            skills={credential.skills}
            directorName={credential.directorName}
            trainerName={credential.trainerName}
            qrCode={qrCode}
          />
        </DocumentStage>
      </div>

      <aside className="verify-cert-side space-y-5 rounded-[22px] border border-black/5 bg-white p-6 sm:p-7 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">{credential.courseName ?? 'Certificate'}</h1>
          <div className="verify-cert-subtitle mt-1 text-sm text-[#64748b]">Issued to {credential.holderName}</div>
        </div>
        <dl className="verify-cert-details divide-y divide-black/5 border-y border-black/5">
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
            <Detail icon={<Clock3 size={16} />} label="Course period" wide>
              {period}
            </Detail>
          )}
          {credential.credentialId && (
            <Detail icon={<Hash size={16} />} label="Credential ID">
              <span className="font-mono">{credential.credentialId}</span>
            </Detail>
          )}
          {credential.skills.length > 0 && (
            <Detail icon={<Sparkles size={16} />} label="Skills">
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {credential.skills.map((skill) => (
                  <li
                    key={skill}
                    className="rounded-full bg-[#eef2f0] px-2.5 py-0.5 text-xs font-semibold text-[#334155]"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </Detail>
          )}
        </dl>
        <CredentialActions
          url={url}
          shareUrl={linkedInShareUrl(credential.code)}
          addToProfileUrl={linkedInAddToProfileUrl(credential)}
          // What the certificate prints: its own skills, or the usual ones when none were recorded.
          skills={credential.skills.length > 0 ? credential.skills : [...DEFAULT_CERTIFICATE_SKILLS]}
          shareMessage={`I've completed ${credential.courseName ?? 'a course'} at ${credential.issuerName}.`}
          downloadName={pdfFileName(credential.holderName, 'certificate')}
        />
        <IssuerCard issuerName={credential.issuerName} />
        <p className="text-xs leading-relaxed text-[#475569]">
          <strong className="text-[#0f172a]">Privacy:</strong> Anyone with your certificate&apos;s link or QR code can
          see your name, course, issue date, certificate ID, skills and the signatories. Share it only with people you
          want to see these. To correct a detail or have a certificate withdrawn, contact the academy office.
        </p>
        <VerificationLink url={url} />
      </aside>
    </div>
  )
}

async function InvoiceView({ credential }: { credential: Valid }) {
  const url = credentialUrl(credential.code)
  const sheet = await lookupInvoiceSheet(credential.code)
  if (!sheet) return <Unavailable />
  const qrCode = await verificationQr(url)
  const number = sheet.form.invoiceNumber
  const date = formatCredentialDate(credential.issueDate)
  const amount = credential.amountPaise === null ? null : formatRupees(credential.amountPaise)

  return (
    // The invoice is a wide half page: banner and invoice on the left, details beside them from lg up.
    <div className="verify-invoice mx-auto grid max-w-[84rem] gap-5 lg:grid-cols-[minmax(0,56rem)_minmax(0,25rem)] lg:justify-center lg:gap-x-8">
      <div className="min-w-0 space-y-5">
        <VerifiedBanner kind="invoice" issuerName={credential.issuerName} />
        <div className="verify-cert-stage">
          <DocumentStage
            width={794}
            height={562}
            maxWidth={896}
            scaleGuess="[--cert-scale:0.41] min-[480px]:[--cert-scale:0.55] sm:[--cert-scale:0.75] lg:[--cert-scale:0.72] min-[1400px]:[--cert-scale:1.128]"
            label={`Invoice ${number}, billed to ${credential.holderName}`}
          >
            <article className="ttk-invoice-paper">
              <InvoiceCopy {...sheet} qrCode={qrCode} verificationCode={credential.code} copy="Customer Copy" />
            </article>
          </DocumentStage>
        </div>
      </div>

      <aside className="verify-cert-side space-y-5 rounded-[22px] border border-black/5 bg-white p-6 sm:p-7 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Invoice <span className="font-mono">{number}</span>
          </h1>
          <div className="mt-1 text-sm text-[#64748b]">
            Compare these details with the invoice you were given. If any differ, the document has been altered.
          </div>
        </div>
        <dl className="verify-cert-details divide-y divide-black/5 border-y border-black/5">
          <Detail icon={<UserRound size={16} />} label="Billed to">
            {credential.holderName}
          </Detail>
          <Detail icon={<Landmark size={16} />} label="Issued by">
            {credential.issuerName}
          </Detail>
          <Detail icon={<CalendarDays size={16} />} label="Invoice date">
            {date}
          </Detail>
          {amount && (
            <Detail icon={<IndianRupee size={16} />} label="Amount paid (incl. GST)">
              {amount}
            </Detail>
          )}
          {credential.courseName && (
            <Detail icon={<FileCheck2 size={16} />} label="For" wide>
              {credential.courseName}
            </Detail>
          )}
        </dl>
        {/* No LinkedIn: an invoice shows what someone paid, and is not something to post. */}
        <CredentialActions
          url={url}
          shareMessage={`Invoice ${number} from ${credential.issuerName}.`}
          downloadName={pdfFileName(credential.holderName, number)}
        />
        <IssuerCard issuerName={credential.issuerName} />
        <p className="text-xs leading-relaxed text-[#475569]">
          <strong className="text-[#0f172a]">Privacy:</strong> Anyone with this invoice&apos;s link or QR code can see
          the whole invoice, including the mobile number, student ID, amounts, balance and payment details. Share it
          only with people you want to see these. To correct a detail, contact the academy office.
        </p>
        <VerificationLink url={url} />
      </aside>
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
