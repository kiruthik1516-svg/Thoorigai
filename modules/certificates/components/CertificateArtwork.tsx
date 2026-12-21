import { brandIdentity } from '@/lib/brand-identity'
import { CertificateBackdrop } from './CertificateBackdrop'
import { CertificateFoilSeal } from './CertificateFoilSeal'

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
 * How much room the words need, so a long name, course or list of skills still fits above the signatures:
 * 0 is the roomy layout, 1 trims the lower half a little, 2 is compact, 3 is tight. It counts the lines the roomy
 * layout would need beyond its own (a one-line name, a two-line sentence, two rows of skills) and turns them
 * into height.
 */
export function certificateDensity(studentName: string, courseName: string, skills: readonly string[]): 0 | 1 | 2 | 3 {
  // Characters a line holds in the roomy layout: the name at 44px Playfair caps, the sentence at 17px Garamond.
  const nameLines = Math.max(1, Math.ceil(studentName.length / NAME_CHARS_PER_LINE))
  const sentenceLines = Math.max(2, Math.ceil((courseName.length + SENTENCE_FIXED_CHARS) / SENTENCE_CHARS_PER_LINE))
  const skillRows = Math.max(2, Math.ceil(skills.length / 2))
  const extraHeight = (nameLines - 1) * 48 + (sentenceLines - 2) * 24 + (skillRows - 2) * 24
  if (extraHeight <= ROOMY_SPARE_HEIGHT) return 0
  if (extraHeight <= TRIMMED_SPARE_HEIGHT) return 1
  return extraHeight <= COMPACT_SPARE_HEIGHT ? 2 : 3
}

const NAME_CHARS_PER_LINE = 20
const SENTENCE_FIXED_CHARS = 95
const SENTENCE_CHARS_PER_LINE = 62
const ROOMY_SPARE_HEIGHT = 12
const TRIMMED_SPARE_HEIGHT = 36
const COMPACT_SPARE_HEIGHT = 110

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
  const density = certificateDensity(studentName, courseName, listedSkills)

  return (
    <article className="ttk-certificate" data-density={density}>
      <CertificateBackdrop />

      <div className="cert-inner">
        <div className="cert-logo">
          <img src={brandIdentity.colourLogoPath} alt={brandIdentity.shortName} />
        </div>

        <div className="cert-kicker">CERTIFICATE OF</div>
        <div className="cert-title">COMPLETION</div>

        <div className="cert-mid">
          <div className="cert-lead">This is to certify that</div>
          <div className="cert-name">{studentName || 'Student Name'}</div>
          <div className="cert-name-rule" />

          <div className="cert-body">
            has successfully completed the <b>{courseName || 'Course Name'} Program</b> at{' '}
            <b className="nb">{brandIdentity.legalName}</b>
            {startDate && endDate ? (
              <>
                {' '}
                from <b className="nb">{formatCertificateDate(startDate)}</b> to{' '}
                <b className="nb">{formatCertificateDate(endDate)}</b>
              </>
            ) : endDate ? (
              <>
                {' '}
                on <b className="nb">{formatCertificateDate(endDate)}</b>
              </>
            ) : null}
            .
          </div>

          <div className="cert-box">
            <div className="cert-note">
              During the course, the candidate demonstrated dedication, professionalism, and technical proficiency in
              the following core competencies:
            </div>
            <ul className="skills-list">
              {listedSkills.map((skill, i) => (
                <li key={`${i}-${skill}`}>{skill}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="cert-sigs">
        <div className="sig-block">
          <div className="sig-mark">
            {directorSignature && <img src={directorSignature} alt={`Signature of ${directorName}`} />}
          </div>
          <div className="sig-line" />
          <div className="sig-name">{directorName || 'Director'}</div>
          <div className="sig-role">Director</div>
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

      <CertificateFoilSeal />

      <div className="cert-meta">
        <div className="meta-block">
          <div className="lbl">Certificate No.</div>
          <div className="val">{certificateId}</div>
        </div>
        {qrCode !== undefined ? (
          <div className="cert-qr">
            {qrCode ? <img src={qrCode} alt="Scan to verify this certificate" /> : <div className="cert-qr-blank" />}
          </div>
        ) : null}
        <div className="meta-block">
          <div className="lbl">Date of issue</div>
          <div className="val">{formatCertificateDate(issueDate)}</div>
        </div>
      </div>
    </article>
  )
}
