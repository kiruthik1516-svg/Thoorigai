import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { brand } from '@/lib/brand'
import { formatCredentialDate } from '@/lib/verification/credential'
import { lookupCredential } from '@/lib/verification/lookup'

export const alt = `Verified credential from ${brand.displayName}`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Read once; it does not depend on the request.
const logo = `data:image/png;base64,${readFileSync(path.join(process.cwd(), 'public/thoorigai-logo.png')).toString('base64')}`

/** The preview card LinkedIn and chat apps show when a credential link is shared. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const credential = await lookupCredential(code)
  const valid = credential.status === 'valid' ? credential : null

  const eyebrow = valid
    ? valid.kind === 'certificate'
      ? 'VERIFIED CERTIFICATE'
      : 'VERIFIED INVOICE'
    : 'CREDENTIAL CHECK'
  const headline = valid ? valid.holderName : 'Credential verification'
  const subline = valid
    ? valid.kind === 'certificate'
      ? (valid.courseName ?? 'Certificate')
      : `Invoice ${valid.invoiceNumber ?? ''}`
    : `Check certificates and invoices from ${brand.displayName}`
  const issuer = valid?.issuerName ?? brand.displayName

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 64,
        background: 'linear-gradient(135deg, #ffffff 0%, #eef7f2 55%, #cfe8da 100%)',
        color: '#0f172a',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <img src={logo} width={72} height={72} alt="" style={{ borderRadius: 16 }} />
        <div style={{ display: 'flex', fontSize: 30, fontWeight: 700 }}>{issuer}</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            alignItems: 'center',
            gap: 10,
            padding: '8px 20px',
            borderRadius: 999,
            background: valid ? '#1b7a4b' : '#334155',
            color: '#ffffff',
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 3,
          }}
        >
          {valid && (
            // A drawn tick: the image font has no ✓ glyph.
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3.5">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {eyebrow}
        </div>
        <div style={{ display: 'flex', fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>{headline}</div>
        <div style={{ display: 'flex', fontSize: 36, color: '#334155' }}>{subline}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: '#475569' }}>
        <div style={{ display: 'flex' }}>{valid ? `Issued ${formatCredentialDate(valid.issueDate)}` : ''}</div>
        <div style={{ display: 'flex' }}>{brand.verifyBaseUrl.replace(/^https?:\/\//, '')}/verify</div>
      </div>
    </div>,
    { ...size },
  )
}
