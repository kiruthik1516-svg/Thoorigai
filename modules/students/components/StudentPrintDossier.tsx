import type { ReactNode } from 'react'
import type { Payment, Student } from '@/lib/types'
import { knownPhone, money } from '@/lib/formatters'
import { paymentMethodLabel, paymentReferenceLines } from '@/lib/payment-parts'
import { formatIndiaDate, indiaToday } from '@/lib/dates'
import { brand } from '@/lib/brand'
import { batchSchedule } from '@/lib/batch-schedule'
import { differenceRupees, percentageOfRupees } from '@/lib/money'
import { displayPercent, gradeFor, isPassingScore } from '@/lib/grading'
import { attendancePercent, tallyAttendance } from '@/lib/attendance'
import { courseLabel } from '@/modules/students/course-label'

export interface StudentPrintDossierProps {
  student: Student
  payments: Payment[]
  attendance: { id: string; sessionDate: string; status: 'Present' | 'Absent' | 'Exempt' | 'Late' | 'Excused' }[]
  assessments: {
    id: string
    title: string
    date: string
    score: number
    maxScore: number
    remarks?: string | null
    gradedAt?: string | null
  }[]
  categoryName?: string | null
  courseDuration?: string | null
  gstRate?: number
  isPortalPrint?: boolean
  /** Verification code of an issued certificate; shown on the record so it can be checked online. */
  certificateVerificationCode?: string | null
}

/** Rows that fit on one A4 sheet below the page header, so a long table continues on the next sheet, never clips. */
const PAYMENT_ROWS_FIRST = 18
const PAYMENT_ROWS_NEXT = 28
const ASSESSMENT_ROWS_FIRST = 16
const ASSESSMENT_ROWS_NEXT = 28
const ATTENDANCE_SESSIONS_SHOWN = 36

/** Splits rows into sheets: the first sheet holds fewer because it also carries a summary above the table. */
function paginate<T>(rows: T[], first: number, next: number): T[][] {
  if (rows.length === 0) return [[]]
  const pages: T[][] = [rows.slice(0, first)]
  for (let i = first; i < rows.length; i += next) pages.push(rows.slice(i, i + next))
  return pages
}

function shortDate(value?: string | null): string {
  return value ? formatIndiaDate(value, { fallback: value }) : '—'
}

export function StudentPrintDossier({
  student,
  payments,
  attendance,
  assessments,
  categoryName,
  courseDuration,
  gstRate = 18,
  isPortalPrint = false,
  certificateVerificationCode = null,
}: StudentPrintDossierProps) {
  // Staff never receive fee data (moneyHidden); the financial pages are left out for them.
  const hideMoney = Boolean(student.moneyHidden)
  const balance = differenceRupees(student.total, student.paid)
  const isSettled = balance === 0
  const history = payments.filter((p) => p.studentId === student.registerId)
  const today = indiaToday()
  const issuedOn = formatIndiaDate(today)

  const duration = courseDuration && courseDuration !== 'null' ? courseDuration : undefined
  const { title: courseTitle, plan } = courseLabel(student, new Map([[student.course.trim().toLowerCase(), duration]]))
  const schedule = batchSchedule(student.batchStartDate, duration, today, student.batchEndDate, student.classDays)
  const address = [student.area, student.city, student.state, student.country].filter(Boolean).join(', ')
  const gender = [student.gender, student.maritalStatus].filter(Boolean).join(' · ')
  const phone = knownPhone(student.phone)
  const altPhone = knownPhone(student.altPhone)
  const tags = (student.knowledgeTags ?? []).filter((tag) => {
    const t = tag.trim().toLowerCase()
    return t && t !== courseTitle.trim().toLowerCase() && t !== student.course.trim().toLowerCase()
  })

  // Attendance
  const totalSessions = attendance.length
  const presentSessions = attendance.filter((a) => a.status === 'Present').length
  const absentSessions = attendance.filter((a) => a.status === 'Absent').length
  const lateSessions = attendance.filter((a) => a.status === 'Late').length
  const exemptSessions = attendance.filter((a) => a.status === 'Exempt' || a.status === 'Excused').length
  // The same rule as every other screen: Late counts as attended, exempt sessions are left out.
  const attendanceRate = attendancePercent(tallyAttendance(attendance.map((a) => a.status)))

  // Assessments
  const totalEvaluations = assessments.length
  const avgScore =
    totalEvaluations > 0
      ? Math.round(
          assessments.reduce((acc, curr) => acc + (curr.score / (curr.maxScore || 100)) * 100, 0) / totalEvaluations,
        )
      : null
  const passedEvaluations = assessments.filter((a) => isPassingScore(a.score, a.maxScore || 100)).length
  const showRemarks = assessments.some((a) => a.remarks)

  const recentAttendance = [...attendance].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
  const hasAcademics = totalSessions > 0 || totalEvaluations > 0

  // Each sheet is built first so every footer can say "Page n of N".
  const sheets: { key: string; label: string; body: ReactNode }[] = []

  sheets.push({
    key: 'profile',
    label: 'Student record',
    body: (
      <>
        <section className="mb-5">
          <div className="flex items-end justify-between gap-4 pb-3 border-b border-slate-300">
            <div>
              <h2 className="text-xl font-extrabold text-slate-950 tracking-tight leading-tight">{student.name}</h2>
              <p className="text-[11px] text-slate-600 mt-1">
                <span className="font-mono font-bold text-slate-900">TAI-{student.registerId}</span>
              </p>
            </div>
            {!hideMoney && (
              <p className="text-[11px] font-semibold text-slate-900">
                {isSettled ? 'Fees paid in full' : `Balance due ${money(balance)}`}
              </p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-x-10 gap-y-5">
          <DetailGroup title="Enrolment">
            <Field label="Course">{courseTitle}</Field>
            {plan && <Field label="Plan">{plan}</Field>}
            {categoryName && <Field label="Category">{categoryName}</Field>}
            {student.batchStartDate && <Field label="Batch start">{formatIndiaDate(student.batchStartDate)}</Field>}
            {schedule?.endDate && <Field label="Course ends">{formatIndiaDate(schedule.endDate)}</Field>}
            {schedule && <Field label="Progress">{schedule.label}</Field>}
            {!hideMoney && student.studentSource && <Field label="Source">{student.studentSource}</Field>}
          </DetailGroup>

          <DetailGroup title="Contact">
            <Field label="Phone">{phone ? `+91 ${phone}` : 'Not added'}</Field>
            {altPhone && <Field label="Alternate phone">{`+91 ${altPhone}`}</Field>}
            {student.email && <Field label="Email">{student.email}</Field>}
            {address && <Field label="Address">{address}</Field>}
            {student.dob && <Field label="Date of birth">{shortDate(student.dob)}</Field>}
            {gender && <Field label="Gender / status">{gender}</Field>}
          </DetailGroup>
        </div>

        {tags.length > 0 && (
          <section className="mt-5 pt-4 border-t border-slate-200">
            <h3 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Skills</h3>
            <p className="text-[11px] text-slate-800">{tags.join(' · ')}</p>
          </section>
        )}

        {certificateVerificationCode && (
          <section className="mt-5 pt-4 border-t border-slate-200">
            <h3 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Certificate</h3>
            <p className="text-[11px] text-slate-800">
              Issued. Verify at{' '}
              <span className="font-mono">{brand.verifyBaseUrl.replace(/^https?:\/\//, '')}/verify</span> with code{' '}
              <span className="font-mono font-bold">{certificateVerificationCode}</span>.
            </p>
          </section>
        )}

        {hasAcademics && (
          <section className="mt-6 pt-4 border-t border-slate-200">
            <h3 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-2">Progress at a glance</h3>
            <div className="grid grid-cols-4 gap-3">
              <Stat label="Sessions recorded" value={String(totalSessions)} />
              <Stat label="Attendance" value={attendanceRate === null ? '—' : `${attendanceRate}%`} />
              <Stat label="Tests taken" value={String(totalEvaluations)} />
              <Stat label="Average score" value={avgScore === null ? '—' : `${avgScore}%`} />
            </div>
          </section>
        )}
      </>
    ),
  })

  if (!hideMoney) {
    const pages = paginate(history, PAYMENT_ROWS_FIRST, PAYMENT_ROWS_NEXT)
    pages.forEach((rows, pageIndex) => {
      const first = pageIndex === 0
      const last = pageIndex === pages.length - 1
      sheets.push({
        key: `fees-${pageIndex}`,
        label: first ? 'Fees and payments' : 'Fees and payments (continued)',
        body: (
          <>
            {first && (
              <div className="grid grid-cols-4 gap-3 mb-5">
                <Stat label="Course fee" value={money(student.total)} />
                <Stat label="Paid" value={money(student.paid)} />
                <Stat label="Balance" value={money(balance)} />
                <Stat label="Cleared" value={`${isSettled ? 100 : percentageOfRupees(student.paid, student.total)}%`} />
              </div>
            )}

            {history.length > 0 ? (
              <table className="w-full text-left border-collapse text-[10px]">
                <thead>
                  <tr className="border-b-2 border-slate-800 text-slate-700 uppercase text-[9px] tracking-wide">
                    <th className="py-1.5 pr-3 font-bold">Invoice</th>
                    <th className="py-1.5 pr-3 font-bold">Date</th>
                    <th className="py-1.5 pr-3 font-bold">For</th>
                    <th className="py-1.5 pr-3 font-bold">Method</th>
                    <th className="py-1.5 pr-3 font-bold">Reference</th>
                    <th className="py-1.5 text-right font-bold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td className="py-1.5 pr-3 font-mono font-bold text-slate-900">{p.invoice || '—'}</td>
                      <td className="py-1.5 pr-3 text-slate-700">{shortDate(p.date)}</td>
                      <td className="py-1.5 pr-3 text-slate-800">{p.paymentType || '—'}</td>
                      <td className="py-1.5 pr-3 text-slate-700">{paymentMethodLabel(p) || '—'}</td>
                      <td className="py-1.5 pr-3 font-mono text-[9px] text-slate-600">
                        {paymentReferenceLines(p).join(', ') || '—'}
                      </td>
                      <td className="py-1.5 text-right font-mono font-bold text-slate-900">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                {last && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-800">
                      <td colSpan={5} className="py-2 pr-3 font-bold text-slate-900 uppercase text-[9px] tracking-wide">
                        Total paid ({history.length} {history.length === 1 ? 'payment' : 'payments'})
                      </td>
                      <td className="py-2 text-right font-mono font-bold text-slate-950">{money(student.paid)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : (
              <p className="text-[11px] text-slate-500 py-4">No payments recorded yet.</p>
            )}

            {last && <p className="mt-4 text-[9px] text-slate-500">Amounts include GST at {gstRate}%.</p>}
          </>
        ),
      })
    })
  }

  if (hasAcademics) {
    const pages = paginate(assessments, ASSESSMENT_ROWS_FIRST, ASSESSMENT_ROWS_NEXT)
    pages.forEach((rows, pageIndex) => {
      const first = pageIndex === 0
      sheets.push({
        key: `academics-${pageIndex}`,
        label: first ? 'Attendance and assessments' : 'Assessments (continued)',
        body: (
          <>
            {first && totalSessions > 0 && (
              <section className="mb-6">
                <div className="flex items-baseline justify-between pb-1.5 mb-2.5 border-b border-slate-300">
                  <h3 className="text-[10px] font-bold text-slate-900 uppercase tracking-wider">Attendance</h3>
                  <p className="text-[10px] text-slate-600">
                    {presentSessions} present · {absentSessions} absent
                    {lateSessions > 0 ? ` · ${lateSessions} late` : ''}
                    {exemptSessions > 0 ? ` · ${exemptSessions} exempt` : ''}
                    {attendanceRate !== null ? ` · ${attendanceRate}%` : ''}
                  </p>
                </div>
                <ul className="grid grid-cols-4 gap-x-4 gap-y-1 text-[9px]">
                  {recentAttendance.slice(0, ATTENDANCE_SESSIONS_SHOWN).map((a) => (
                    <li key={a.id} className="flex justify-between border-b border-slate-100 py-0.5">
                      <span className="text-slate-700">{shortDate(a.sessionDate)}</span>
                      <span className={a.status === 'Absent' ? 'font-bold text-slate-950' : 'text-slate-600'}>
                        {a.status === 'Excused' ? 'Exempt' : a.status}
                      </span>
                    </li>
                  ))}
                </ul>
                {totalSessions > ATTENDANCE_SESSIONS_SHOWN && (
                  <p className="mt-1.5 text-[9px] text-slate-500">
                    Latest {ATTENDANCE_SESSIONS_SHOWN} of {totalSessions} sessions.
                  </p>
                )}
              </section>
            )}

            {totalEvaluations > 0 && (
              <section>
                {first && (
                  <div className="flex items-baseline justify-between pb-1.5 mb-2.5 border-b border-slate-300">
                    <h3 className="text-[10px] font-bold text-slate-900 uppercase tracking-wider">Assessments</h3>
                    <p className="text-[10px] text-slate-600">
                      {passedEvaluations} of {totalEvaluations} passed
                      {avgScore !== null ? ` · average ${avgScore}%` : ''}
                    </p>
                  </div>
                )}
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-700 uppercase text-[9px] tracking-wide">
                      <th className="py-1.5 pr-3 font-bold">Assessment</th>
                      <th className="py-1.5 pr-3 font-bold">Date</th>
                      <th className="py-1.5 pr-3 text-right font-bold">Score</th>
                      <th className="py-1.5 pr-3 text-right font-bold">%</th>
                      <th className="py-1.5 pr-3 font-bold">Grade</th>
                      {showRemarks && <th className="py-1.5 font-bold">Remarks</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((a) => {
                      const max = a.maxScore || 100
                      return (
                        <tr key={a.id}>
                          <td className="py-1.5 pr-3 font-semibold text-slate-900">{a.title}</td>
                          <td className="py-1.5 pr-3 text-slate-700">{shortDate(a.date || a.gradedAt)}</td>
                          <td className="py-1.5 pr-3 text-right font-mono text-slate-900">
                            {a.score} / {max}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-slate-900">
                            {displayPercent(a.score, max)}%
                          </td>
                          <td className="py-1.5 pr-3 text-slate-800">{gradeFor(a.score, max)}</td>
                          {showRemarks && <td className="py-1.5 text-slate-600">{a.remarks || ''}</td>}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </section>
            )}
          </>
        ),
      })
    })
  }

  return (
    <div
      className={`student-dossier-print-container font-sans text-slate-900 ${
        isPortalPrint ? 'student-dossier-print-portal' : 'max-w-[210mm] mx-auto'
      }`}
    >
      {sheets.map((sheet, index) => (
        <article key={sheet.key} className="dossier-page">
          <div>
            <header className="flex items-start justify-between gap-4 pb-3 mb-5 border-b-2 border-slate-900">
              <div>
                <p className="text-sm font-extrabold text-slate-950 uppercase tracking-wide">{brand.legalName}</p>
                <p className="text-[11px] text-slate-600 mt-0.5">{sheet.label}</p>
              </div>
              <div className="text-right text-[10px] text-slate-600">
                <p className="font-mono font-bold text-slate-900">TAI-{student.registerId}</p>
                <p>Issued {issuedOn}</p>
              </div>
            </header>
            {sheet.body}
          </div>

          <footer className="border-t border-slate-300 pt-2 text-[9px] text-slate-500 flex items-center justify-between">
            <span>
              {student.name} · TAI-{student.registerId} · {brand.displayName}
            </span>
            <span className="font-mono font-bold">
              Page {index + 1} of {sheets.length}
            </span>
          </footer>
        </article>
      ))}
    </div>
  )
}

function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider pb-1.5 mb-2 border-b border-slate-200">
        {title}
      </h3>
      <dl className="space-y-2">{children}</dl>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[9px] text-slate-500">{label}</dt>
      <dd className="text-[11px] font-semibold text-slate-950 m-0 break-words">{children}</dd>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-slate-300 rounded-md px-3 py-2">
      <p className="text-[9px] text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-bold text-slate-950 font-mono mt-0.5">{value}</p>
    </div>
  )
}
