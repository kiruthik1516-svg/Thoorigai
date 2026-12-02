'use client'

import { CartesianGrid, ReferenceArea, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts'
import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import { PASS_PERCENT } from '@/lib/grading'
import type { ScatterPoint } from './academicMetrics'

const AT_RISK = '#d9485f'
const ON_TRACK = 'var(--g1)'

const chartConfig = {
  onTrack: { label: 'On track', color: ON_TRACK },
  atRisk: { label: 'At risk', color: AT_RISK },
} satisfies ChartConfig

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ScatterPoint }[] }) {
  const p = active ? payload?.[0]?.payload : undefined
  if (!p) return null
  return (
    <div className="min-w-[12rem] p-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl text-xs space-y-0.5">
      <div className="font-semibold text-[var(--ink)]">
        {p.name} <span className="font-mono text-[var(--mute)]">#{p.registerId}</span>
      </div>
      <div className="text-[var(--mute)]">{p.course}</div>
      <div className="flex justify-between gap-3 pt-1">
        <span className="text-[var(--mute)]">Attendance</span>
        <span className="font-bold font-mono text-[var(--ink)]">
          {p.attendanceRate}% ({p.attended}/{p.counted})
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-[var(--mute)]">Avg score</span>
        <span className="font-bold font-mono text-[var(--ink)]">
          {p.avgPercent}% ({p.graded} graded)
        </span>
      </div>
      <div className="pt-1 text-[var(--mute)]">Click to open their record</div>
    </div>
  )
}

/**
 * One dot per student per course: attendance across, average score up. The shaded corner is below
 * both thresholds. Dots are coloured by the At Risk rule, so they match the At Risk tab.
 */
export function AttendanceScoreScatter({
  points,
  missing,
  onSelectStudent,
}: {
  points: ScatterPoint[]
  /** Students left out because they have attendance or scores but not both. */
  missing: number
  onSelectStudent: (studentId: string) => void
}) {
  if (points.length === 0) {
    return <p className="empty-note">No student has both attendance and a graded result in this period.</p>
  }

  const atRisk = points.filter((p) => p.reasons.length > 0)
  const onTrack = points.filter((p) => p.reasons.length === 0)
  const bothLow = points.filter((p) => p.attendanceRate < LOW_ATTENDANCE_PERCENT && p.avgPercent < PASS_PERCENT)
  const select = (entry: unknown) => {
    const e = entry as { payload?: ScatterPoint } & Partial<ScatterPoint>
    const id = e?.payload?.studentId ?? e?.studentId
    if (id) onSelectStudent(id)
  }

  return (
    <div className="p-3 sm:p-5 flex flex-col gap-3">
      <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
        <ScatterChart
          margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
          accessibilityLayer
          title="Attendance against average score, one dot per student"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <ReferenceArea
            x1={0}
            x2={LOW_ATTENDANCE_PERCENT}
            y1={0}
            y2={PASS_PERCENT}
            fill={AT_RISK}
            fillOpacity={0.07}
            stroke="none"
          />
          <ReferenceLine x={LOW_ATTENDANCE_PERCENT} stroke={AT_RISK} strokeDasharray="4 4" strokeOpacity={0.5} />
          <ReferenceLine y={PASS_PERCENT} stroke={AT_RISK} strokeDasharray="4 4" strokeOpacity={0.5} />
          <XAxis
            type="number"
            dataKey="attendanceRate"
            padding={{ left: 8, right: 8 }}
            name="Attendance"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(v) => `${v}%`}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
            label={{ value: 'Attendance', position: 'insideBottom', offset: -4, fill: 'var(--mute)', fontSize: 10 }}
          />
          <YAxis
            type="number"
            dataKey="avgPercent"
            padding={{ top: 8, bottom: 8 }}
            name="Average score"
            domain={[0, 100]}
            ticks={[0, 20, 40, 60, 80, 100]}
            tickFormatter={(v) => `${v}%`}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
          />
          <ZAxis range={[60, 60]} />
          <ChartTooltip cursor={{ strokeDasharray: '3 3' }} content={<PointTooltip />} />
          <Scatter
            name="On track"
            data={onTrack}
            fill={ON_TRACK}
            fillOpacity={0.65}
            onClick={select}
            className="cursor-pointer"
          />
          <Scatter
            name="At risk"
            data={atRisk}
            fill={AT_RISK}
            fillOpacity={0.8}
            onClick={select}
            className="cursor-pointer"
          />
        </ScatterChart>
      </ChartContainer>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)] text-xs text-[var(--mute)]">
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ON_TRACK }} aria-hidden /> On track{' '}
            <strong className="text-[var(--ink)]">{onTrack.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: AT_RISK }} aria-hidden /> At risk{' '}
            <strong className="text-[var(--ink)]">{atRisk.length}</strong>
          </span>
        </span>
        <span>
          Low on both:{' '}
          <strong className={bothLow.length > 0 ? 'text-[#b53c37]' : 'text-[var(--ink)]'}>{bothLow.length}</strong>
          {missing > 0 && <> · {missing} without both figures not shown</>}
        </span>
      </div>
    </div>
  )
}
