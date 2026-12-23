'use client'

import { useMemo, useState } from 'react'
import type { Student } from '@/lib/types'
import { attendanceSummary, attendanceWeek, type AttendanceRecord } from './model'
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, ShieldCheck, XCircle } from 'lucide-react'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Gauge } from '@/components/ui/Gauge'
import { AttendanceLogExport } from '../AttendanceLogExport'

export function AttendancePanel({
  student,
  attendance,
  categoryName,
  courseDuration,
  closedDays,
  canSign,
}: {
  student: Student
  attendance: AttendanceRecord[]
  /** The student's course category and length, for the log sheet's wording and its end date. */
  categoryName?: string | null
  courseDuration?: string | null
  /** The days the calendar closes student classes, which the log sheet marks (YYYY-MM-DD). */
  closedDays?: readonly string[]
  /** The viewer may read signatures (not staff), so the log sheet can carry the authorized signature. */
  canSign?: boolean
}) {
  const [weekOffset, setWeekOffset] = useState(0)
  const { totalSessions, presentSessions, absentSessions, exemptSessions, attendanceRate } =
    attendanceSummary(attendance)
  const hasRecords = totalSessions > 0
  const { weekDays, weekRangeLabel, isCurrentWeek, weekSummary } = useMemo(
    () => attendanceWeek(attendance, weekOffset),
    [attendance, weekOffset],
  )

  return (
    <section aria-label="Classroom Attendance" className="space-y-4">
      <div className="panel p-6 bg-white border border-slate-200/80 shadow-xs rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
              <CalendarCheck size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Attendance</h3>
              <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
                Class sessions recorded for {student.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {hasRecords && (
              <span
                className={`text-xs font-semibold ${
                  attendanceRate >= 80 ? 'text-emerald-700' : attendanceRate >= 70 ? 'text-amber-700' : 'text-rose-700'
                }`}
              >
                {attendanceRate >= 80 ? 'Good standing' : attendanceRate >= 70 ? 'Average' : 'Low attendance'}
              </span>
            )}
            <AttendanceLogExport
              student={student}
              attendance={attendance}
              categoryName={categoryName}
              courseDuration={courseDuration}
              closedDays={closedDays}
              canSign={canSign}
            />
            <Link
              href={`/attendance?search=${encodeURIComponent(student.name)}`}
              className={buttonVariants({ variant: 'outline', size: 'sm', className: 'text-xs font-semibold' })}
            >
              <CalendarCheck size={14} className="mr-1.5 text-emerald-600" />
              <span>Open attendance</span>
            </Link>
          </div>
        </div>

        {hasRecords ? (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Semicircle Gauge vs 75% threshold */}
            <div className="flex flex-col items-center justify-center p-4 rounded-[22px] bg-[var(--panel)] border border-[var(--border)]">
              <Gauge
                value={attendanceRate}
                size={150}
                label="Attendance rate"
                sublabel={attendanceRate >= 75 ? 'Meets the 75% minimum' : 'Below the 75% minimum'}
              />
            </div>

            {/* Roster Metrics Breakdown */}
            <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <Metric label="Rate" value={`${attendanceRate}%`} note="Of counted sessions" />
              <Metric label="Present" value={presentSessions} note="Attended" />
              <Metric label="Absent" value={absentSessions} note="Missed" />
              <Metric label="Exempt" value={exemptSessions} note="Approved leave" />
            </div>
          </div>
        ) : (
          <p className="mt-5 rounded-[18px] bg-[var(--panel)] border border-[var(--border)] px-4 py-5 text-sm text-[var(--mute)] text-center">
            No attendance recorded yet. The rate appears after the first class is marked.
          </p>
        )}

        {/* Weekly Attendance Schedule & Historic Navigation */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Weekly record</h4>
              {isCurrentWeek ? (
                <span className="text-[11px] font-bold text-emerald-700">This week</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="text-[11px] font-semibold text-[var(--g1)] hover:underline transition-colors cursor-pointer"
                >
                  Back to this week
                </button>
              )}
            </div>

            {/* Historic Week Navigation */}
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekOffset((prev) => prev - 1)}
                className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
                aria-label="Previous week"
              >
                <ChevronLeft size={14} className="mr-0.5" />
                <span>Previous</span>
              </Button>

              <span className="text-xs font-semibold text-slate-800">{weekRangeLabel}</span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekOffset((prev) => prev + 1)}
                disabled={weekOffset >= 4}
                className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                aria-label="Next week"
              >
                <span>Next</span>
                <ChevronRight size={14} className="ml-0.5" />
              </Button>
            </div>
          </div>

          {/* 7-Day Week Calendar Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {weekDays.map((day) => {
              const att = day.record
              return (
                <div
                  key={day.dateStr}
                  className={`p-3 rounded-xl border text-xs flex flex-col justify-between min-h-[96px] transition-all ${
                    day.isToday
                      ? 'border-[var(--g1)] ring-2 ring-[var(--g1)]/15 bg-white'
                      : 'border-slate-200/80 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1 pb-1">
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase block">{day.dayName}</span>
                      <span className="text-xs font-bold text-slate-900 block">{shortDay(day.dateStr)}</span>
                    </div>
                    {day.isToday && (
                      <span className="text-[10px] font-bold uppercase text-[var(--g1)] tracking-wider">Today</span>
                    )}
                  </div>

                  <div className="pt-2">
                    {att ? (
                      <span
                        className={`inline-flex items-center gap-1 w-full justify-center py-1 text-[11px] font-bold ${
                          att.status === 'Present'
                            ? 'text-emerald-800'
                            : att.status === 'Absent'
                              ? 'text-rose-800'
                              : att.status === 'Exempt' || att.status === 'Excused'
                                ? 'text-sky-800'
                                : 'text-amber-800'
                        }`}
                      >
                        {att.status === 'Present' && <CheckCircle2 size={12} className="shrink-0" />}
                        {att.status === 'Absent' && <XCircle size={12} className="shrink-0" />}
                        {(att.status === 'Exempt' || att.status === 'Excused') && (
                          <ShieldCheck size={12} className="shrink-0" />
                        )}
                        {att.status === 'Late' && <Clock size={12} className="shrink-0" />}
                        <span>{att.status === 'Excused' ? 'Exempt' : att.status}</span>
                      </span>
                    ) : day.isFuture ? (
                      <span className="text-[11px] text-slate-500 font-medium italic block text-center py-1">
                        Upcoming
                      </span>
                    ) : day.dayName === 'Sun' ? (
                      <span className="text-[11px] text-slate-500 font-medium block text-center py-1">Weekend</span>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-medium block text-center py-1">No Session</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Week Summary Bar */}
          {weekSummary.total > 0 ? (
            <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex flex-wrap items-center justify-between gap-2 text-slate-600">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span>
                  Logged this week: <strong className="text-slate-900">{weekSummary.total} sessions</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-emerald-700 font-semibold">{weekSummary.present} Present</span>
                {weekSummary.absent > 0 && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="text-rose-700 font-semibold">{weekSummary.absent} Absent</span>
                  </>
                )}
                {weekSummary.exempt > 0 && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="text-sky-700 font-semibold">{weekSummary.exempt} Exempt</span>
                  </>
                )}
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                {(() => {
                  const countable = weekSummary.total - weekSummary.exempt
                  const rate = countable > 0 ? Math.round((weekSummary.present / countable) * 100) : 100
                  return `${rate}% weekly attendance`
                })()}
              </span>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500 italic py-1">
              No attendance sessions recorded for this week ({weekRangeLabel}).
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-08" as "8 Dec", matching how dates read elsewhere. */
function shortDay(iso: string): string {
  const [, month, day] = iso.split('-').map(Number)
  return `${day} ${MONTHS[month - 1]}`
}

function Metric({ label, value, note }: { label: string; value: string | number; note: string }) {
  return (
    <div className="p-3.5 rounded-[18px] bg-[var(--panel)] border border-[var(--border)]">
      <span className="text-[11px] font-semibold text-[var(--mute)] uppercase tracking-wider block">{label}</span>
      <strong className="text-2xl font-extrabold text-[var(--text-heading)] mt-0.5 block">{value}</strong>
      <span className="text-[11px] text-[var(--mute)] font-medium">{note}</span>
    </div>
  )
}
