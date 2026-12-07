'use client'

import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import type { TrendGranularity, TrendPoint } from './academicMetrics'

const chartConfig = {
  rate: {
    label: 'Attendance',
    color: 'var(--g1)',
  },
} satisfies ChartConfig

const PER: Record<TrendGranularity, string> = { day: 'per day', week: 'per week', month: 'per month' }

export function AttendanceTrendChart({ data, granularity }: { data: TrendPoint[]; granularity: TrendGranularity }) {
  if (data.length === 0) return <p className="empty-note">No attendance marked in this period.</p>

  const best = data.reduce((a, b) => (b.rate > a.rate ? b : a))
  const worst = data.reduce((a, b) => (b.rate < a.rate ? b : a))
  const below = data.filter((p) => p.rate < LOW_ATTENDANCE_PERCENT).length

  return (
    <div className="p-3 sm:p-5 flex flex-col gap-3">
      <ChartContainer config={chartConfig} className="aspect-auto h-[220px] w-full">
        <AreaChart
          data={data}
          margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
          accessibilityLayer
          title={`Attendance ${PER[granularity]}`}
        >
          <defs>
            <linearGradient id="attendanceTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--g1)" stopOpacity={0.3} />
              <stop offset="95%" stopColor="var(--g1)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={16}
            tick={{ fill: 'var(--mute)', fontSize: 11 }}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            width={44}
            tick={{ fill: 'var(--mute)', fontSize: 10 }}
            tickFormatter={(val) => `${val}%`}
          />
          <ReferenceLine
            y={LOW_ATTENDANCE_PERCENT}
            stroke="#b53c37"
            strokeDasharray="4 4"
            strokeOpacity={0.6}
            label={{
              value: `${LOW_ATTENDANCE_PERCENT}% threshold`,
              position: 'insideBottomRight',
              fill: '#b53c37',
              fontSize: 10,
            }}
          />
          <ChartTooltip
            cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
            content={
              <ChartTooltipContent
                indicator="dot"
                className="min-w-[11rem] p-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl"
                formatter={(value, _name, item) => {
                  const point = item?.payload as TrendPoint | undefined
                  return (
                    <div className="flex w-full flex-col gap-0.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[var(--mute)]">Attendance:</span>
                        <span className="font-bold text-[var(--ink)] tabular-nums">{Number(value)}%</span>
                      </div>
                      {point && (
                        <span className="text-[var(--mute)]">
                          {point.attended} of {point.counted} sessions
                        </span>
                      )}
                    </div>
                  )
                }}
                labelFormatter={(_, payload) => (
                  <span className="font-semibold text-xs text-[var(--ink)]">
                    {String(payload?.[0]?.payload?.fullLabel ?? '')}
                  </span>
                )}
              />
            }
          />
          <Area
            type="monotone"
            dataKey="rate"
            stroke="var(--g1)"
            strokeWidth={2.5}
            fill="url(#attendanceTrendFill)"
            connectNulls
            dot={data.length <= 40 ? { fill: 'var(--card)', stroke: 'var(--g1)', strokeWidth: 2, r: 3 } : false}
            activeDot={{ fill: 'var(--g1)', stroke: 'var(--card)', strokeWidth: 2, r: 5 }}
          />
        </AreaChart>
      </ChartContainer>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)] text-xs text-[var(--mute)]">
        <span>
          Best: <strong className="text-[var(--ink)]">{best.rate}%</strong> ({best.fullLabel})
        </span>
        <span>
          Lowest: <strong className="text-[var(--ink)]">{worst.rate}%</strong> ({worst.fullLabel})
        </span>
        <span>
          {below === 0 ? (
            'Every point at or above the threshold'
          ) : (
            <>
              <strong className="text-[#b53c37]">{below}</strong> of {data.length} below {LOW_ATTENDANCE_PERCENT}%
            </>
          )}
        </span>
      </div>
    </div>
  )
}
