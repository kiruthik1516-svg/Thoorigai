'use client'

import { useEffect, useState } from 'react'
import { apiErrorMessage } from '@/lib/api/error-message'
import type { AcademicReportData } from '@/modules/reports/service'
import type { ReportDateRange } from './dateRange'

/** Wait for the date inputs to settle before asking the server, so typing a date sends one request. */
const FETCH_DELAY_MS = 300

const rangeKey = ({ start, end }: ReportDateRange) => `${start}|${end}`

/**
 * Academic report data for the selected window. The page renders the server-loaded window; when
 * the range changes this fetches just that window from /api/reports/academic, cancelling any
 * request for a range the user has already moved away from. Until the new data arrives the last
 * loaded data is returned with `loading` set.
 */
export function useAcademicReportData(
  initialData: AcademicReportData,
  initialRange: ReportDateRange,
  range: ReportDateRange,
): { data: AcademicReportData; loading: boolean; error: string | null } {
  const [loaded, setLoaded] = useState({ key: rangeKey(initialRange), data: initialData })
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)

  const { start, end } = range
  const key = rangeKey(range)
  const invalid = !start || !end || start > end
  const isCurrent = loaded.key === key

  useEffect(() => {
    if (isCurrent || invalid) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ startDate: start, endDate: end })
        const response = await fetch(`/api/reports/academic?${params}`, { signal: controller.signal })
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(apiErrorMessage(body, 'Could not load academic data for these dates.'))
        setLoaded({ key, data: body.data as AcademicReportData })
      } catch (err) {
        if (controller.signal.aborted) return
        setFailure({
          key,
          message: err instanceof Error ? err.message : 'Could not load academic data for these dates.',
        })
      }
    }, FETCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, start, end, isCurrent, invalid])

  const error = invalid
    ? 'Start date must be on or before end date.'
    : failure?.key === key && !isCurrent
      ? failure.message
      : null
  return { data: loaded.data, loading: !isCurrent && !error, error }
}
