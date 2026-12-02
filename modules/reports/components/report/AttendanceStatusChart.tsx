'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import type { CourseStatusBreakdown } from './academicMetrics'

const STATUSES = [
  { key: 'present', label: 'Present', color: '#1f9d63' },
  { key: 'late', label: 'Late', color: '#e0a526' },
  { key: 'absent', label: 'Absent', color: '#d9485f' },
  { key: 'exempt', label: 'Exempt', color: '#5aa9e6' },
] as const

type StatusKey = (typeof STATUSES)[number]['key']

const chartConfig = Object.fromEntries(
  STATUSES.map((s) => [s.key, { label: s.label, color: s.color }]),
) satisfies ChartConfig

type Row = CourseStatusBreakdown & Record<`${StatusKey}Pct`, number>

function RowTooltip({ active, payload }: { active?: boolean; payload?: { payload?: Row }[] }) {
  const row = active ? payload?.[0]?.payload : undefined
  if (!row) return null
  return (
    <div className="min-w-[11rem] p-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl text-xs space-y-0.5">
      <div className="font-semibold text-[var(--ink)]">{row.course}</div>
      {STATUSES.map((s) => (
        <div key={s.key} className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[var(--mute)]">
            <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
          <span className="font-mono text-[var(--ink)]">
            {row[s.key]} <span className="text-[var(--mute)]">({row[`${s.key}Pct`]}%)</span>
          </span>
        </div>
      ))}
      <div className="pt-1 text-[var(--mute)]">{row.total} marks</div>
    </div>
  )
}

/** Share of attendance marks by status, one bar per course. */
export function AttendanceStatusChart({ rows }: { rows: CourseStatusBreakdown[] }) {
  if (rows.length === 0) return <p className="empty-note">No attendance marked in this period.</p>

  const data: Row[] = rows.map((r) => {
    const pct = (n: number) => (r.total > 0 ? Math.round((n / r.total) * 1000) / 10 : 0)
    return {
      ...r,
      presentPct: pct(r.present),
      latePct: pct(r.late),
      absentPct: pct(r.absent),
      exemptPct: pct(r.exempt),
    }
  })
  const height = Math.max(120, 44 + rows.length * 34)

  return (
    <div className="p-3 sm:p-5 flex flex-col gap-3">
      <ChartContainer config={chartConfig} className="aspect-auto w-full" style={{ height }}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
          barCategoryGap={8}
          accessibilityLayer
          title="Attendance marks by status, per course"
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(v) => `${v}%`}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
          />
          <YAxis
            type="category"
            dataKey="course"
            width={120}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--text)', fontSize: 11 }}
            tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
          />
          <ChartTooltip cursor={{ fill: 'var(--panel)' }} content={<RowTooltip />} />
          {STATUSES.map((s) => (
            <Bar key={s.key} dataKey={`${s.key}Pct`} name={s.label} stackId="status" fill={s.color} />
          ))}
        </BarChart>
      </ChartContainer>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 border-t border-[var(--border)] text-xs text-[var(--mute)]">
        {STATUSES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
        <span className="ml-auto">Share of all marks; Late counts as attended, Exempt is left out of rates.</span>
      </div>
    </div>
  )
}
