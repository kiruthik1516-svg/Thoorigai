'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { money } from '@/lib/formatters'
import type { ReportMetrics } from './metrics'

const chartConfig = {
  amount: {
    label: 'Fees collected',
    color: 'var(--g1)',
  },
} satisfies ChartConfig

export function PaymentVelocityChart({
  data,
  revenue,
  transactionCount,
}: {
  data: ReportMetrics['velocity']
  revenue: number
  transactionCount: number
}) {
  return (
    <>
      {data.length === 0 ? (
        <p className="empty-note">No payments in these dates.</p>
      ) : (
        <div className="p-3 sm:p-5 flex flex-col gap-3">
          <ChartContainer config={chartConfig} className="aspect-auto h-[240px] w-full">
            <BarChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={16}
                tick={{ fill: 'var(--mute)', fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                width={64}
                allowDecimals={false}
                tick={{ fill: 'var(--mute)', fontSize: 10 }}
                tickFormatter={(val) => money(Number(val))}
              />
              <ChartTooltip
                cursor={{ fill: 'var(--hover-bg)' }}
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    className="min-w-[10rem] p-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl"
                    formatter={(value) => (
                      <div className="flex w-full items-center justify-between gap-3 text-xs">
                        <span className="text-[var(--mute)]">Collected:</span>
                        <span className="font-bold text-[var(--ink)] tabular-nums">{money(Number(value))}</span>
                      </div>
                    )}
                    labelFormatter={(_, payload) => (
                      <span className="font-semibold text-xs text-[var(--ink)]">
                        {String(payload?.[0]?.payload?.fullDate ?? '')}
                      </span>
                    )}
                  />
                }
              />
              <Bar dataKey="amount" fill="var(--g1)" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ChartContainer>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border)] text-xs text-[var(--mute)]">
            <span>
              Collected in this period: <strong className="text-[var(--ink)] tabular-nums">{money(revenue)}</strong>
            </span>
            <span>
              Average payment:{' '}
              <strong className="text-[var(--ink)] tabular-nums">
                {money(transactionCount ? Math.round(revenue / transactionCount) : 0)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </>
  )
}
