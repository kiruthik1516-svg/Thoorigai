'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ArrowRight, CalendarCheck } from 'lucide-react'

// recharts is only needed for the donut, so it loads after the page is interactive (mobile audit).
const AttendanceDonut = dynamic(() => import('./AttendanceDonut').then((m) => m.AttendanceDonut), {
  ssr: false,
  loading: () => (
    <div className="mx-auto aspect-square w-full max-w-[170px] max-h-[170px] rounded-full border-[14px] border-[var(--border)]" />
  ),
})

export interface TodayAttendanceSummaryProps {
  present: number
  absent: number
  totalMarked: number
  rate: number
  linkHref?: string
  linkLabel?: string
  className?: string
}

export function TodayAttendanceSummary({
  present,
  absent,
  totalMarked,
  rate,
  linkHref = '/attendance',
  linkLabel = 'Open attendance',
  className = '',
}: TodayAttendanceSummaryProps) {
  const marked = totalMarked > 0

  const chartData = [
    { status: 'present', count: present, fill: 'url(#attendance-present-pattern)' },
    { status: 'absent', count: absent, fill: 'url(#attendance-absent-pattern)' },
  ]

  return (
    <div className={`panel p-5 flex flex-col ${className}`}>
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <h2 className="text-sm font-semibold text-[var(--text-heading)]">Today&rsquo;s attendance</h2>
        {marked && (
          <Link
            href={linkHref}
            className="group flex items-center gap-1 text-xs font-semibold text-[var(--g1)] hover:underline underline-offset-4"
          >
            <span>{linkLabel}</span>
            <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      {!marked ? (
        // Nothing marked yet: say so, instead of a grey ring and a row of zeros.
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--g4)] text-[var(--g1)]">
            <CalendarCheck size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text-heading)]">Not marked yet today</p>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              Present and absent counts appear once a class is marked.
            </p>
          </div>
          <Link
            href={linkHref}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold text-[var(--g1)] hover:bg-[var(--g4)]"
            style={{ textDecoration: 'none' }}
          >
            Mark attendance <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 flex flex-col items-center justify-center relative">
              <AttendanceDonut chartData={chartData} isEmpty={false} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold text-[var(--text-heading)] leading-none">{rate}%</span>
                <span className="text-[11px] font-semibold text-[var(--mute)] mt-0.5 uppercase tracking-wider">
                  Present
                </span>
              </div>
            </div>

            <div className="md:col-span-7 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--mute)]">Present</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-heading)]">{present}</p>
                <p className="mt-0.5 text-[11px] text-[var(--mute)]">{rate}% of marked</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--mute)]">Absent</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-heading)]">{absent}</p>
                <p className="mt-0.5 text-[11px] text-[var(--mute)]">{100 - rate}% of marked</p>
              </div>
              <p className="col-span-2 text-xs text-[var(--mute)]">
                {totalMarked} {totalMarked === 1 ? 'student' : 'students'} marked today. Late counts as present; exempt
                days are left out.
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[var(--border)]">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--border)]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default TodayAttendanceSummary
