'use client'

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from 'recharts'
import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { GRADE_BANDS, PASS_PERCENT, type Grade } from '@/lib/grading'
import type { ScoreBin } from './academicMetrics'

/** Same colours as Grading Studio's grade bands. */
export const GRADE_COLOR: Record<Grade, string> = {
  Remedial: '#e11d48',
  Pass: '#f59e0b',
  'First Class': '#6366f1',
  Distinction: '#10b981',
}

const chartConfig = { count: { label: 'Results', color: 'var(--g1)' } } satisfies ChartConfig

function BinTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ScoreBin }[] }) {
  const bin = active ? payload?.[0]?.payload : undefined
  if (!bin) return null
  const to = bin.from >= 95 ? 100 : bin.from + 4
  return (
    <div className="min-w-[9rem] p-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl text-xs space-y-0.5">
      <div className="font-semibold text-[var(--ink)]">
        {bin.from}–{to}%
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-[var(--mute)]">Results</span>
        <span className="font-bold font-mono text-[var(--ink)]">{bin.count}</span>
      </div>
      <div style={{ color: GRADE_COLOR[bin.grade] }} className="font-semibold">
        {bin.grade}
      </div>
    </div>
  )
}

/** Graded results by score, in 5% bins coloured by grade, with the pass mark marked. */
export function ScoreDistributionChart({ bins }: { bins: ScoreBin[] }) {
  const total = bins.reduce((sum, b) => sum + b.count, 0)
  if (total === 0) return <p className="empty-note">No graded results in this period.</p>

  const perGrade = GRADE_BANDS.map((band) => ({
    ...band,
    count: bins.filter((b) => b.grade === band.grade).reduce((sum, b) => sum + b.count, 0),
  }))

  return (
    <div className="p-3 sm:p-5 flex flex-col gap-3">
      <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
        <BarChart
          data={bins}
          margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
          barCategoryGap={2}
          accessibilityLayer
          title="Graded results by score"
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            interval={3}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={32}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
          />
          <ReferenceLine
            x={`${PASS_PERCENT}%`}
            position="start"
            stroke="#b53c37"
            strokeDasharray="4 4"
            label={{ value: 'Pass mark', position: 'insideTopLeft', fill: '#b53c37', fontSize: 10 }}
          />
          <ChartTooltip cursor={{ fill: 'var(--panel)' }} content={<BinTooltip />} />
          <Bar dataKey="count" radius={[3, 3, 0, 0]}>
            {bins.map((bin) => (
              <Cell key={bin.from} fill={GRADE_COLOR[bin.grade]} />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[var(--border)] text-xs">
        {perGrade.map((g) => (
          <div key={g.grade} className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ background: GRADE_COLOR[g.grade] }}
              aria-hidden
            />
            <span className="truncate text-[var(--mute)]" title={`${g.grade} · ${g.label}`}>
              {g.grade}
            </span>
            <strong className="ml-auto text-[var(--ink)]">
              {g.count} <span className="font-normal text-[var(--mute)]">({Math.round((g.count / total) * 100)}%)</span>
            </strong>
          </div>
        ))}
      </div>
    </div>
  )
}
