import type { CSSProperties } from 'react'
import type { Student } from '@/lib/types'
import { brandIdentity } from '@/lib/brand-identity'
import { indiaToday } from '@/lib/dates'
import { knownPhone } from '@/lib/formatters'
import { batchSchedule } from '@/lib/batch-schedule'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import {
  buildAttendanceLog,
  completionDate,
  formatLogPercent,
  formatSlashDate,
  type LogCellKind,
  type LogMonth,
} from '@/lib/attendance-log'
import { CertificateSeal } from '@/modules/certificates/components/CertificateSeal'
import { courseLabel } from '@/modules/students/course-label'

export interface AttendanceLogSheetProps {
  student: Pick<
    Student,
    'registerId' | 'name' | 'phone' | 'course' | 'batch' | 'batchStartDate' | 'batchEndDate' | 'classDays'
  >
  attendance: readonly { sessionDate: string; status: string }[]
  /** The course's category; an Internship category gives the sheet its internship wording. */
  categoryName?: string | null
  courseDuration?: string | null
  /** The days the calendar closes student classes (YYYY-MM-DD); a class day on the list with no record prints as H. */
  closedDays?: readonly string[]
  /** Who mentors the student: any team member. Printed under the mentor's line. */
  mentorName?: string
  /** The mentor's signature, a PNG data URL. Without one the line is left for signing by hand. */
  mentorSignature?: string
  /** The authorized signatory, an admin. Printed under their line. */
  authorizedName?: string
  /** The authorized signatory's signature, a PNG data URL. Without one the line is left for signing by hand. */
  authorizedSignature?: string
}

/** Month rows that fit on one landscape A4 sheet with the header, the details and (on the last sheet) the totals and signatures. */
const MONTHS_PER_SHEET = 8

/** A month row is 7 mm on a full sheet; a short course has fewer rows, so they grow (up to 11 mm) to fill the sheet. */
const MIN_ROW_MM = 7
const MAX_ROW_MM = 11
const rowHeightMm = (months: number) => Math.min(MAX_ROW_MM, MIN_ROW_MM + Math.max(0, MONTHS_PER_SHEET - months) * 0.8)

const INTERNSHIP = /intern/i

const SYMBOL: Record<LogCellKind, string> = {
  present: 'P',
  late: 'L',
  absent: 'A',
  exempt: 'E',
  sunday: 'S',
  off: 'W',
  closed: 'H',
  none: '',
  void: '',
}

const CELL_TITLE: Partial<Record<LogCellKind, string>> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  exempt: 'Exempt',
  closed: 'Holiday: classes closed',
}

const LEGEND_TEXT: Partial<Record<LogCellKind, string>> = {
  present: 'P = Present',
  late: 'L = Late (counted present)',
  absent: 'A = Absent',
  exempt: 'E = Exempt (not counted)',
  sunday: 'S = Sunday',
  off: 'W = Weekly off',
  closed: 'H = Holiday (no class)',
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out.length > 0 ? out : [[]]
}

/** The attendance log sheet: one landscape A4 sheet per eight months, the totals and signature lines on the last. */
export function AttendanceLogSheet({
  student,
  attendance,
  categoryName,
  courseDuration,
  closedDays,
  mentorName,
  mentorSignature,
  authorizedName,
  authorizedSignature,
}: AttendanceLogSheetProps) {
  const today = indiaToday()
  const duration = courseDuration && courseDuration !== 'null' ? courseDuration : undefined
  const closed = new Set(closedDays ?? [])
  const schedule = batchSchedule(
    student.batchStartDate,
    duration,
    today,
    student.batchEndDate,
    student.classDays,
    closed,
  )
  const startDate = student.batchStartDate ?? null
  // The completion date is never before the last recorded session (see completionDate).
  const endDate = completionDate(schedule?.endDate ?? student.batchEndDate ?? null, attendance)

  const log = buildAttendanceLog({
    records: attendance,
    startDate,
    endDate,
    classDays: student.classDays,
    closedDays: closed,
    today,
  })

  const internship = INTERNSHIP.test(categoryName ?? '') || INTERNSHIP.test(student.course)
  const { title: courseTitle } = courseLabel(student, new Map([[student.course.trim().toLowerCase(), duration]]))
  const program = internship && !INTERNSHIP.test(courseTitle) ? `Internship – ${courseTitle}` : courseTitle
  const person = internship ? 'Intern' : 'Student'
  const sheetTitle = `${internship ? 'Internship attendance' : 'Attendance'} log sheet`
  const record = `Official ${internship ? 'Internship ' : ''}Attendance Record`

  const sheets = chunk(log.months, MONTHS_PER_SHEET)
  const percentTone = log.percent === null ? '' : log.percent >= LOW_ATTENDANCE_PERCENT ? 'is-present' : 'is-absent'

  return (
    <div className="alog">
      {sheets.map((months, index) => {
        const last = index === sheets.length - 1
        return (
          <article
            key={months[0]?.key ?? 'empty'}
            className="alog-page"
            aria-label={`${sheetTitle}, page ${index + 1} of ${sheets.length}`}
          >
            <div className="alog-body">
              <header className="alog-header">
                <div className="alog-brand">
                  <img className="alog-logo" src={brandIdentity.logoPath} alt="" />
                  <div>
                    <h2>{brandIdentity.legalName}</h2>
                    <p>{brandIdentity.address}</p>
                    <p>
                      <b>Phone: {brandIdentity.phone}</b> | <b>{brandIdentity.tagline}</b>
                    </p>
                  </div>
                </div>
                <div className="alog-title">
                  <h1>{sheetTitle}</h1>
                  <span className="alog-badge">{program}</span>
                </div>
              </header>

              <dl className="alog-info">
                <dt>{person} Name</dt>
                <dd className="alog-name">{student.name}</dd>
                <dt>{person} ID</dt>
                <dd>TAI-{student.registerId}</dd>
                <dt>{internship ? 'Internship Program' : 'Course'}</dt>
                <dd>{program}</dd>
                <dt>Mobile No.</dt>
                <dd>{knownPhone(student.phone) ?? '—'}</dd>
                <dt>Date of Commencement</dt>
                <dd>{formatSlashDate(startDate)}</dd>
                <dt>Date of Completion</dt>
                <dd>{formatSlashDate(endDate)}</dd>
              </dl>

              <section className="alog-record">
                <div className="alog-record-head">
                  <h3>Daily attendance record{index > 0 ? ' (continued)' : ''}</h3>
                  <ul className="alog-legend">
                    {log.legend.map((kind) => (
                      <li key={kind}>
                        <span className={`alog-swatch is-${kind}`} aria-hidden="true" />
                        {LEGEND_TEXT[kind]}
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  role="table"
                  aria-label="Daily attendance by month"
                  className="alog-grid"
                  style={{ '--alog-row': `${rowHeightMm(months.length)}mm` } as CSSProperties}
                >
                  <div role="row" className="alog-row alog-row-head">
                    <div role="columnheader" className="alog-head alog-month">
                      Month &amp; Year
                    </div>
                    {DAYS.map((day) => (
                      <div key={day} role="columnheader" className="alog-head">
                        {day}
                      </div>
                    ))}
                    <div role="columnheader" className="alog-head" title="Days attended">
                      P
                    </div>
                    <div role="columnheader" className="alog-head" title="Days absent">
                      A
                    </div>
                  </div>
                  {months.map((month) => (
                    <MonthRow key={month.key} month={month} />
                  ))}
                </div>
              </section>

              {last && (
                <div className="alog-summary">
                  <div>
                    <span>Total working days</span>
                    <strong>{log.workingDays}</strong>
                  </div>
                  <div>
                    <span>Days present</span>
                    <strong className="is-present">{log.present}</strong>
                  </div>
                  <div>
                    <span>Days absent</span>
                    <strong className="is-absent">{log.absent}</strong>
                  </div>
                  <div>
                    <span>Attendance percentage</span>
                    <strong className={percentTone}>{formatLogPercent(log.percent)}</strong>
                  </div>
                </div>
              )}
            </div>

            <div className="alog-foot">
              {last && (
                <div className={`alog-signatures${mentorName || authorizedName ? ' has-names' : ''}`}>
                  <Signatory caption="Mentor Signatory" name={mentorName} signature={mentorSignature} />
                  {/* The company's stamp, pressed between the two signatures. */}
                  <div className="alog-seal-slot" aria-hidden="true">
                    <CertificateSeal className="alog-seal" />
                  </div>
                  <Signatory caption="Authorized Signatory" name={authorizedName} signature={authorizedSignature} />
                </div>
              )}
              <p className="alog-note">
                {record} • Issued solely by {brandIdentity.legalName} • Generated {formatSlashDate(today)}
                {sheets.length > 1 ? ` • Page ${index + 1} of ${sheets.length}` : ''}
              </p>
            </div>
          </article>
        )
      })}
    </div>
  )
}

/** A signature line with the signer's name under it (a blank line to sign by hand when there is no signature). */
function Signatory({ caption, name, signature }: { caption: string; name?: string; signature?: string }) {
  return (
    <div>
      <span className="alog-line">
        {signature && (
          <img className="alog-signature" src={signature} alt={`${caption.replace(' Signatory', '')} signature`} />
        )}
      </span>
      <span className="alog-signer">{name}</span>
      <p>{caption}</p>
    </div>
  )
}

function MonthRow({ month }: { month: LogMonth }) {
  return (
    <div role="row" className="alog-row">
      <div role="rowheader" className="alog-month">
        {month.label}
      </div>
      {month.cells.map((cell) => (
        <div key={cell.day} role="cell" className={`alog-cell is-${cell.kind}`} title={CELL_TITLE[cell.kind]}>
          {SYMBOL[cell.kind]}
        </div>
      ))}
      <div role="cell" className="alog-total is-present" title="Days attended">
        {month.present}
      </div>
      <div role="cell" className="alog-total is-absent" title="Days absent">
        {month.absent}
      </div>
    </div>
  )
}
