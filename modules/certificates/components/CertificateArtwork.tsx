import { brand } from '@/lib/brand'

/** Shown when a certificate has no skills recorded (matches what has always been printed). */
export const DEFAULT_CERTIFICATE_SKILLS = [
  'Project Development',
  'Data Analysis',
  'Team Collaboration',
  'Problem Solving',
]

/** "05 Dec 2026", or an em dash for a missing or unreadable date. Date-only values, no time-zone shift. */
export function formatCertificateDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export type CertificateArtworkProps = {
  studentName: string
  courseName: string
  startDate?: string | null
  endDate?: string | null
  issueDate?: string | null
  certificateId: string
  skills: readonly string[]
  directorName?: string | null
  trainerName?: string | null
  /** Signature images (data URLs) printed above the lines. */
  directorSignature?: string
  trainerSignature?: string
  /** Verification QR as an image URL. `undefined` leaves the QR out (not issued yet); `null` keeps a blank slot. */
  qrCode?: string | null
}

/**
 * The certificate itself: a 620 x 877 px design (A4 portrait), styled by `.ttk-certificate` in globals.css.
 * Used by the admin print page and the public credential page, so both show the same document.
 */
export function CertificateArtwork({
  studentName,
  courseName,
  startDate,
  endDate,
  issueDate,
  certificateId,
  skills,
  directorName,
  trainerName,
  directorSignature,
  trainerSignature,
  qrCode,
}: CertificateArtworkProps) {
  const listedSkills = skills.length > 0 ? skills : DEFAULT_CERTIFICATE_SKILLS

  return (
    <article className="ttk-certificate">
      <div className="corner-tri tl" />
      <div className="corner-tri tr" />
      <div className="corner-tri bl" />
      <div className="corner-tri br" />
      <div className="corner-gold tl" />
      <div className="corner-gold tr" />
      <div className="corner-gold bl" />
      <div className="corner-gold br" />
      <div className="frame-border" />
      <div className="frame-gold" />

      <div className="cert-inner">
        <div className="cert-logo">
          <img src={brand.logoPath} alt={brand.shortName} />
        </div>

        <div className="cert-title">
          CERTIFICATE OF
          <br />
          COMPLETION
        </div>
        <div className="divider">
          <span className="ln" />
          <span className="star">★</span>
          <span className="ln" />
        </div>

        <div className="cert-lead">This is to certify that</div>
        <div className="cert-name">{studentName || 'Student Name'}</div>
        <div className="cert-name-rule" />

        <div className="cert-body">
          has successfully completed the <b>{courseName || 'Course Name'}</b> Program at <b>{brand.legalName}</b>
          {startDate && endDate ? (
            <>
              , from <b>{formatCertificateDate(startDate)}</b> to <b>{formatCertificateDate(endDate)}</b>
            </>
          ) : endDate ? (
            <>
              , on <b>{formatCertificateDate(endDate)}</b>
            </>
          ) : null}
          .
        </div>

        <div className="cert-note">
          During the Course, the candidate demonstrated dedication, professionalism, and technical proficiency in:
        </div>
        <ul className="skills-list">
          {listedSkills.map((skill, i) => (
            <li key={`${i}-${skill}`}>{skill}</li>
          ))}
        </ul>

        <div className="cert-footer-strip">
          <div className="idrow">
            <div className="id-block">
              <div className="lbl">Certificate ID</div>
              <div className="val">{certificateId}</div>
            </div>
            {qrCode !== undefined ? (
              <div className="cert-qr">
                {qrCode ? (
                  <img src={qrCode} alt="Scan to verify this certificate" />
                ) : (
                  <div className="cert-qr-blank" />
                )}
                <span>Scan to verify</span>
              </div>
            ) : null}
            <div className="id-block" style={{ textAlign: 'right' }}>
              <div className="lbl">Date Issued</div>
              <div className="val">{formatCertificateDate(issueDate)}</div>
            </div>
          </div>

          <div className="sig-row">
            <div className="sig-block">
              <div className="sig-mark">
                {directorSignature && <img src={directorSignature} alt={`Signature of ${directorName}`} />}
              </div>
              <div className="sig-line" />
              <div className="sig-name">{directorName || 'Director'}</div>
              <div className="sig-role">Director</div>
            </div>

            <div className="seal">
              <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="50" cy="50" r="46" fill="#0e1c3d" />
                <circle cx="50" cy="50" r="46" fill="none" stroke="#d4af37" strokeWidth="3" />
                <circle cx="50" cy="50" r="36" fill="none" stroke="#d4af37" strokeWidth="1" />
                <polygon points="50,28 54,40 66,40 56,48 60,60 50,52 40,60 44,48 34,40 46,40" fill="#d4af37" />
                <text
                  x="50"
                  y="82"
                  textAnchor="middle"
                  fill="#f2d375"
                  fontSize="7"
                  fontFamily="Poppins,sans-serif"
                  letterSpacing="1"
                >
                  CERTIFIED
                </text>
              </svg>
            </div>

            <div className="sig-block">
              <div className="sig-mark">
                {trainerSignature && <img src={trainerSignature} alt={`Signature of ${trainerName}`} />}
              </div>
              <div className="sig-line" />
              <div className="sig-name">{trainerName || 'Trainer'}</div>
              <div className="sig-role">Trainer</div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
