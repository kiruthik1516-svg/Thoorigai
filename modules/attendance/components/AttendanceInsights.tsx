import Link from 'next/link'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Phone } from 'lucide-react'
import { isExemptStatus } from '@/lib/attendance'
import { formatIndiaDate } from '@/lib/dates'
import { knownPhone } from '@/lib/formatters'
import type { AttendanceTrend } from '@/lib/attendance'
import type { AtRiskStudent, StripDay } from '@/modules/attendance/insights'

const DOT: Record<string, string> = {
  Present: 'bg-emerald-600',
  Late: 'bg-amber-500',
  Absent: 'bg-rose-600',
}

/** The latest sessions as small squares, oldest to newest: a pattern is clearer than a percentage. */
export function SessionStrip({ days }: { days: StripDay[] }) {
  if (days.length === 0) return <span className="text-xs text-slate-500">No sessions</span>
  const absent = days.filter((d) => d.status === 'Absent').length
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`Last ${days.length} sessions: ${days.length - absent} attended or exempt, ${absent} absent`}
    >
      {days.map((d) => (
        <span
          key={d.date}
          title={`${formatIndiaDate(d.date)}: ${isExemptStatus(d.status) ? 'Exempt' : d.status}`}
          className={`h-3.5 w-1.5 rounded-sm ${DOT[d.status] ?? 'bg-slate-300'}`}
        />
      ))}
    </span>
  )
}

export function TrendBadge({ trend }: { trend: AttendanceTrend | null }) {
  if (!trend) return null
  const Icon = trend.direction === 'up' ? ArrowUpRight : trend.direction === 'down' ? ArrowDownRight : ArrowRight
  const tone =
    trend.direction === 'up' ? 'text-emerald-700' : trend.direction === 'down' ? 'text-rose-700' : 'text-slate-500'
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${tone}`}
      title="Last 30 days compared with the 30 days before"
    >
      <Icon size={12} aria-hidden="true" />
      {trend.direction === 'flat' ? 'Steady' : `${Math.abs(trend.points)} pts`}
      <span className="sr-only">
        {trend.direction === 'up' ? ' up' : trend.direction === 'down' ? ' down' : ''} on the month before
      </span>
    </span>
  )
}

/** Students to call: a low rate overall, or several absences in a row. Worst first, with a way to reach them. */
export function AtRiskPanel({ students }: { students: AtRiskStudent[] }) {
  return (
    <section className="panel shadow-xs border border-slate-200/90 overflow-hidden" aria-labelledby="at-risk-heading">
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/50">
        <h2 id="at-risk-heading" className="text-base font-bold text-slate-900">
          Students to follow up
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Below 75% attendance, or absent three or more sessions in a row. Worst first.
        </p>
      </div>
      {students.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">No one needs a call right now.</p>
      ) : (
        <div className="data-wrap" role="region" aria-label="Students to follow up" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold uppercase text-slate-900 tracking-wider">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4 text-center">Attendance</th>
                <th className="py-3 px-4">Absent in a row</th>
                <th className="py-3 px-4">Last present</th>
                <th className="py-3 px-4 text-right">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {students.map((s) => {
                const phone = knownPhone(s.phone)
                const digits = phone?.replace(/\D/g, '').slice(-10)
                return (
                  <tr key={`${s.courseId}:${s.registerId}`} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <Link
                        href={`/students/${s.registerId}`}
                        className="inline-flex min-h-6 items-center font-semibold text-slate-900 hover:underline"
                      >
                        {s.studentName}
                      </Link>
                      <span className="ml-2 font-mono text-xs text-slate-500">#{s.registerId}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{s.courseName}</td>
                    <td className="py-3 px-4 text-center">
                      <span className={`font-bold ${s.percent < 75 ? 'text-rose-700' : 'text-slate-900'}`}>
                        {s.percent.toFixed(0)}%
                      </span>
                      <span className="ml-1.5 text-xs text-slate-500">
                        {s.presentSessions}/{s.sessions}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{s.streak > 0 ? `${s.streak} sessions` : '—'}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {s.lastPresent ? formatIndiaDate(s.lastPresent) : 'Never'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {phone && digits ? (
                        <span className="inline-flex items-center gap-3">
                          <a
                            href={`tel:+91${digits}`}
                            className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-slate-900 hover:underline"
                            aria-label={`Call ${s.studentName}`}
                          >
                            <Phone size={13} aria-hidden="true" />
                            Call
                          </a>
                          <a
                            href={`https://wa.me/91${digits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 items-center text-xs font-semibold text-slate-900 hover:underline"
                            aria-label={`WhatsApp ${s.studentName}`}
                          >
                            WhatsApp
                          </a>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">No number</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
