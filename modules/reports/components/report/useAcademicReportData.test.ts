// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { AcademicReportData } from '@/modules/reports/service'
import type { ReportDateRange } from './dateRange'
import { useAcademicReportData } from './useAcademicReportData'

const empty: AcademicReportData = { attendanceRecords: [], assessmentRecords: [], resultRecords: [] }
const november: AcademicReportData = {
  attendanceRecords: [
    {
      id: 'a1',
      sessionDate: '2026-11-03',
      status: 'Present',
      studentId: 's1',
      studentName: 'Asha',
      studentRegisterId: 9001,
      courseId: 'c1',
      courseName: 'Full Stack',
    },
  ],
  assessmentRecords: [],
  resultRecords: [],
}
const december = { start: '2026-12-01', end: '2026-12-02' }
const novemberRange = { start: '2026-11-01', end: '2026-11-30' }

const fetchMock = vi.fn()

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

function renderWithRange(initial: ReportDateRange = december) {
  return renderHook(({ range }) => useAcademicReportData(empty, december, range), {
    initialProps: { range: initial },
  })
}

describe('useAcademicReportData', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('uses the server-loaded data without fetching', async () => {
    const { result } = renderWithRange()
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current).toEqual({ data: empty, loading: false, error: null })
  })

  it('fetches only the new window when the range changes', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: november }))
    const { result, rerender } = renderWithRange()

    rerender({ range: novemberRange })
    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBe(empty)

    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/reports/academic?startDate=2026-11-01&endDate=2026-11-30')
    expect(result.current).toEqual({ data: november, loading: false, error: null })
  })

  it('sends one request after the dates settle and cancels the one left behind', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: november }))
    const { rerender } = renderWithRange()

    rerender({ range: { start: '2026-11-01', end: '2026-12-02' } })
    await act(() => vi.advanceTimersByTimeAsync(100))
    rerender({ range: novemberRange })
    await act(() => vi.advanceTimersByTimeAsync(300))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toContain('endDate=2026-11-30')
  })

  it('keeps the last data and reports the server error', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { error: { message: 'Database unavailable.' } }))
    const { result, rerender } = renderWithRange()

    rerender({ range: novemberRange })
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(result.current).toEqual({ data: empty, loading: false, error: 'Database unavailable.' })
  })

  it('does not fetch a backwards range', async () => {
    const { result, rerender } = renderWithRange()
    rerender({ range: { start: '2026-12-05', end: '2026-12-01' } })
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current.error).toMatch(/start date/i)
    expect(result.current.loading).toBe(false)
  })
})
