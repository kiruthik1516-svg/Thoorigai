'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { ExternalLink, X } from 'lucide-react'
import { useDialog } from '@/lib/hooks/useDialog'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import { PASS_PERCENT, displayPercent } from '@/lib/grading'
import type { StudentDetail } from './academicMetrics'

/** Sessions shown before "showing the latest N"; the attendance tab and CSV have the full list. */
const SESSION_LIMIT = 60

function formatDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const STATUS_CLASS: Record<string, string> = {
  Present: 'bg-emerald-500/15 text-[#1b7a4b]',
  Absent: 'bg-rose-500/15 text-[#b53c37]',
  Late: 'bg-amber-500/15 text-[#854d0e]',
  Exempt: 'bg-sky-500/15 text-sky-800',
  Excused: 'bg-sky-500/15 text-sky-800',
}

function Stat({ label, value, hint, alert }: { label: string; value: string; hint: string; alert?: boolean }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3">
      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mute)]">{label}</div>
      <div className={`text-xl font-extrabold ${alert ? 'text-[#b53c37]' : 'text-[var(--text)]'}`}>{value}</div>
      <div className="text-[11px] text-[var(--mute)]">{hint}</div>
    </div>
  )
}

/**
 * Side drawer with one student's attendance and results in the selected period, across all of
 * their courses. Escape, the Back button and the backdrop close it.
 */
export function StudentDrillDown({
  detail,
  periodLabel,
  onClose,
}: {
  detail: StudentDetail
  periodLabel: string
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, panelRef)

  const { attendance } = detail
  const lowAttendance = attendance.rate !== null && attendance.rate < LOW_ATTENDANCE_PERCENT
  const lowScores = detail.avgPercent !== null && detail.avgPercent < PASS_PERCENT

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-drilldown-title"
        className="relative z-10 flex h-full w-full max-w-xl flex-col bg-[var(--bg-canvas-color)] text-[var(--text)] shadow-2xl border-l border-[var(--border)] overflow-y-auto"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-canvas-color)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="student-drilldown-title" className="text-base font-bold truncate">
              {detail.name} <span className="font-mono text-xs text-[var(--mute)]">#{detail.registerId}</span>
            </h2>
            <p className="text-xs text-[var(--mute)]">{periodLabel} · all courses</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {detail.registerId > 0 && (
              <Link
                href={`/students/${detail.registerId}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-full border border-[var(--border)] hover:bg-[var(--panel)] transition-colors"
              >
                Profile <ExternalLink size={12} aria-hidden />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close student details"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--mute)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-5">
          <div>
            <div className="grid grid-cols-3 gap-2.5">
              <Stat
                label="Attendance"
                value={attendance.rate === null ? '—' : `${attendance.rate}%`}
                hint={`${attendance.attended} of ${attendance.counted} sessions`}
                alert={lowAttendance}
              />
              <Stat
                label="Avg score"
                value={detail.avgPercent === null ? '—' : `${detail.avgPercent}%`}
                hint={`${detail.results.length} graded`}
                alert={lowScores}
              />
              <Stat
                label="Failed"
                value={String(detail.failed)}
                hint={`below ${PASS_PERCENT}% of max`}
                alert={detail.failed > 0}
              />
            </div>
            <p className="text-[11px] text-[var(--mute)] mt-2">
              {attendance.absent} absent · {detail.late} late (counted as attended) · {detail.exempt} exempt (left out)
            </p>
          </div>

          {detail.courses.length > 1 && (
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--mute)] mb-2">By course</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--mute)]">
                    <th className="py-1.5 font-semibold">Course</th>
                    <th className="py-1.5 font-semibold">Attendance</th>
                    <th className="py-1.5 font-semibold">Avg score</th>
                    <th className="py-1.5 font-semibold">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {detail.courses.map((c) => (
                    <tr key={c.courseId}>
                      <td className="py-1.5 font-semibold">{c.course}</td>
                      <td className="py-1.5">
                        {c.attendanceRate === null ? '—' : `${c.attendanceRate}% (${c.attended}/${c.counted})`}
                      </td>
                      <td className="py-1.5">{c.avgPercent === null ? '—' : `${c.avgPercent}%`}</td>
                      <td className="py-1.5">{c.graded === 0 ? '—' : `${c.failed} of ${c.graded}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--mute)] mb-2">
              Assessment results ({detail.results.length})
            </h3>
            {detail.results.length === 0 ? (
              <p className="text-xs text-[var(--mute)]">No graded results in this period.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] text-xs">
                {detail.results.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{r.title}</div>
                      <div className="text-[var(--mute)]">
                        {r.course} · {formatDay(r.date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[var(--mute)]">
                        {r.score} / {r.maxScore}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.passed ? 'bg-emerald-500/15 text-[#1b7a4b]' : 'bg-rose-500/15 text-[#b53c37]'
                        }`}
                      >
                        {r.percent === null ? (r.passed ? 'Pass' : 'Fail') : `${displayPercent(r.score, r.maxScore)}%`}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--mute)] mb-2">
              Sessions ({detail.sessions.length})
            </h3>
            {detail.sessions.length === 0 ? (
              <p className="text-xs text-[var(--mute)]">No attendance marked in this period.</p>
            ) : (
              <>
                <ul className="divide-y divide-[var(--border)] text-xs">
                  {detail.sessions.slice(0, SESSION_LIMIT).map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span>
                        <span className="font-mono text-[var(--mute)]">{formatDay(s.sessionDate)}</span>
                        <span className="ml-2">{s.courseName}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_CLASS[s.status] ?? ''}`}
                      >
                        {s.status === 'Excused' ? 'Exempt' : s.status}
                      </span>
                    </li>
                  ))}
                </ul>
                {detail.sessions.length > SESSION_LIMIT && (
                  <p className="pt-2 text-[11px] text-[var(--mute)]">
                    Showing the latest {SESSION_LIMIT}. The Attendance Logs tab and its CSV have them all.
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
