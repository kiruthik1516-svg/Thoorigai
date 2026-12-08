// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
import { AttendanceMarking } from '@/modules/attendance/components/AttendanceMarking'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AttendanceMarking', () => {
  it('supports arrow-key status changes and reports autosave', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-09-29"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
      />,
    )
    // jsdom ignores CSS, so the phone cards and the desktop table both render: use the table here.
    const present = within(screen.getByRole('table')).getByRole('button', { name: 'Present for Asha' })
    present.focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ studentId: 42, status: 'Absent' })
    expect(screen.getByRole('status')).toHaveTextContent('Attendance saved for Asha.')
  })

  it('marks the full roster present and reports a failed autosave', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-09-29"
        roster={[
          { registerId: 42, name: 'Asha', status: null },
          { registerId: 43, name: 'Bala', status: null },
        ]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Mark all present' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const statuses = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body).status)
    expect(statuses).toEqual(['Present', 'Present'])

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const table = within(screen.getByRole('table'))
    await user.click(table.getByRole('button', { name: 'Absent for Asha' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('offline'))
    expect(table.getByRole('button', { name: 'Present for Asha' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('lets phones mark a student from the roster cards', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-09-29"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
      />,
    )
    const cards = within(screen.getByRole('list', { name: 'Roster' }))
    await user.click(cards.getByRole('button', { name: 'Absent for Asha' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ studentId: 42, status: 'Absent' })
    expect(cards.getByRole('button', { name: 'Absent for Asha' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('1 of 1 marked')).toBeInTheDocument()
  })

  const trio = [
    { registerId: 1, name: 'Asha', status: 'Absent' },
    { registerId: 2, name: 'Bala', status: null },
    { registerId: 3, name: 'Chitra', status: null },
  ]

  it('says who is left and marks only the unmarked ones present', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<AttendanceMarking courseId="CRS-01" sessionDate="2026-09-29" roster={trio} />)
    expect(screen.getByText('2 students are not marked yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark remaining present' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const bodies = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body))
    expect(bodies.map((b) => b.studentId).sort()).toEqual([2, 3])
    expect(bodies.every((b) => b.status === 'Present')).toBe(true)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Marked 2 present.'))
    expect(screen.getByText('All 3 students are marked for this day.')).toBeInTheDocument()
  })

  it('undoes a bulk change, clearing the marks it added', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<AttendanceMarking courseId="CRS-01" sessionDate="2026-09-29" roster={trio} />)
    await user.click(screen.getByRole('button', { name: 'Mark all present' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    fetchMock.mockClear()
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const calls = fetchMock.mock.calls.map((call) => ({ method: call[1].method, url: String(call[0]) }))
    // Asha goes back to Absent; Bala and Chitra were unmarked, so their marks are cleared.
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2)
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
    const table = within(screen.getByRole('table'))
    expect(table.getByRole('button', { name: 'Absent for Asha' })).toHaveAttribute('aria-pressed', 'true')
    expect(table.getByRole('button', { name: 'Present for Bala' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps the ones that failed to save and lets them be retried', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: { message: 'Server busy' } }) })
      .mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-09-29"
        roster={[
          { registerId: 2, name: 'Bala', status: null },
          { registerId: 3, name: 'Chitra', status: null },
        ]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Mark all present' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Could not save 1 of 2. Server busy'))
    await user.click(screen.getByRole('button', { name: 'Retry 1 unsaved' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved 1.'))
    expect(screen.queryByRole('button', { name: /Retry/ })).not.toBeInTheDocument()
  })
})
