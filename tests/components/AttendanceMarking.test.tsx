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

  it('offers the ended students that were left out, and tags them once shown', async () => {
    const onToggle = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
        endedHidden={3}
        onToggleEnded={onToggle}
      />,
    )
    await user.click(screen.getByTestId('toggle-ended-students'))
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Show 3 ended students')
    expect(onToggle).toHaveBeenCalledOnce()

    rerender(
      <AttendanceMarking
        // The page re-keys the list when ended students are shown, so it starts from the new roster.
        key="with-ended"
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[
          { registerId: 42, name: 'Asha', status: null },
          { registerId: 43, name: 'Bala', status: null, endedOn: '2026-06-27' },
        ]}
        showEnded
        onToggleEnded={onToggle}
      />,
    )
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Hide ended students')
    expect(within(screen.getByRole('table')).getByText('Batch ended 27 Jun 2026')).toBeInTheDocument()
  })

  it('flags an ended batch on the phone card too, not just the table', () => {
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[{ registerId: 43, name: 'Bala', status: null, endedOn: '2026-06-27' }]}
        showEnded
      />,
    )
    expect(
      within(screen.getByRole('list', { name: 'Roster' })).getByText('Batch ended 27 Jun 2026'),
    ).toBeInTheDocument()
  })

  it('does not offer the toggle when nobody has ended', () => {
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
        onToggleEnded={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('toggle-ended-students')).not.toBeInTheDocument()
  })

  it('offers the students who do not attend on a Saturday, and tags them once shown', async () => {
    const onToggle = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-12"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
        offDayHidden={2}
        offDayName="Saturday"
        onToggleEnded={onToggle}
      />,
    )
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Show 2 students not in class on Saturday')
    await user.click(screen.getByTestId('toggle-ended-students'))
    expect(onToggle).toHaveBeenCalledOnce()

    rerender(
      <AttendanceMarking
        key="with-off-day"
        courseId="CRS-01"
        sessionDate="2026-12-12"
        roster={[
          { registerId: 42, name: 'Asha', status: null },
          { registerId: 43, name: 'Bala', status: null, offDay: true },
        ]}
        offDayHidden={1}
        offDayName="Saturday"
        showEnded
        onToggleEnded={onToggle}
      />,
    )
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Hide students not in class on Saturday')
    expect(within(screen.getByRole('table')).getByText('No class on Saturday')).toBeInTheDocument()
  })

  it('says nobody has class when every student is off that day', () => {
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-13"
        roster={[]}
        offDayHidden={4}
        offDayName="Sunday"
        onToggleEnded={vi.fn()}
      />,
    )
    expect(screen.getByText('No students have class on Sunday')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Show 4 students not in class on Sunday')
  })

  it('heads the empty roster by the weekday when some hidden students have also ended', () => {
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-12"
        roster={[]}
        endedHidden={6}
        offDayHidden={19}
        offDayName="Saturday"
        onToggleEnded={vi.fn()}
      />,
    )
    expect(screen.getByText('No students have class on Saturday')).toBeInTheDocument()
    expect(
      screen.getByText(/6 students have finished their batch and 19 do not attend on Saturday/),
    ).toBeInTheDocument()
  })

  it('names students whose batch has not started and never marks them in bulk', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[
          { registerId: 42, name: 'Asha', status: null },
          // An old mark from before the start date: listed, but only clearable.
          { registerId: 43, name: 'Bala', status: 'Absent', startsOn: '2026-12-15' },
        ]}
        notStarted={[{ registerId: 44, name: 'Chitra', startsOn: '2026-12-20' }]}
      />,
    )
    expect(screen.getByTestId('not-started-students')).toHaveTextContent('Chitra (starts 20 Dec 2026)')
    await user.click(screen.getByRole('button', { name: 'Mark all present' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ studentId: 42 })
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Present for Bala' }))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent("Bala's batch starts on 15 Dec 2026")
  })

  it('asks before changing a mark someone else made', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[{ registerId: 42, name: 'Asha', status: 'Present', markedBy: 'Priya' }]}
      />,
    )
    const table = within(screen.getByRole('table'))
    expect(table.getByText('by Priya')).toBeInTheDocument()
    await user.click(table.getByRole('button', { name: 'Absent for Asha' }))
    expect(confirm).toHaveBeenCalledWith('Priya marked Asha as Present. Change it to Absent?')
    expect(fetchMock).not.toHaveBeenCalled()

    await user.click(table.getByRole('button', { name: 'Absent for Asha' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ status: 'Absent', overwrite: true })
  })

  it('keeps a mark made while the page was open unless the person agrees', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        error: { code: 'ATTENDANCE_MARKED_BY_OTHER', message: 'Priya already marked Asha as Absent.' },
        existing: { status: 'Absent', markedBy: 'Priya' },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(false))
    const user = userEvent.setup()
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-09"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
      />,
    )
    const table = within(screen.getByRole('table'))
    await user.click(table.getByRole('button', { name: 'Present for Asha' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Kept Priya's mark for Asha."))
    expect(table.getByRole('button', { name: 'Absent for Asha' })).toHaveAttribute('aria-pressed', 'true')
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('combines ended and off-day students under one toggle', () => {
    render(
      <AttendanceMarking
        courseId="CRS-01"
        sessionDate="2026-12-12"
        roster={[{ registerId: 42, name: 'Asha', status: null }]}
        endedHidden={3}
        offDayHidden={2}
        offDayName="Saturday"
        onToggleEnded={vi.fn()}
      />,
    )
    expect(screen.getByTestId('toggle-ended-students')).toHaveTextContent('Show 5 hidden students')
  })

  describe('on a day the calendar closes classes', () => {
    const closed = { title: 'Pongal', canMarkAnyway: false, markingAnyway: false }

    it('says why nobody is listed and offers nothing to mark', () => {
      render(
        <AttendanceMarking courseId="CRS-01" sessionDate="2027-01-14" roster={[]} closure={closed} closedHidden={3} />,
      )
      const notice = screen.getByTestId('classes-closed-notice')
      expect(notice).toHaveTextContent('Classes are closed on')
      expect(notice).toHaveTextContent('Pongal')
      expect(notice).toHaveTextContent('3 students are left off the list')
      expect(notice).toHaveTextContent('Only an admin can mark attendance on a closed day.')
      expect(screen.queryByRole('button', { name: 'Mark anyway' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Mark all present' })).not.toBeInTheDocument()
    })

    it('lets an admin mark anyway, and asks the page to switch', async () => {
      const onToggleAnyway = vi.fn()
      render(
        <AttendanceMarking
          courseId="CRS-01"
          sessionDate="2027-01-14"
          roster={[]}
          closure={{ ...closed, canMarkAnyway: true }}
          closedHidden={1}
          onToggleAnyway={onToggleAnyway}
        />,
      )
      expect(screen.getByTestId('classes-closed-notice')).toHaveTextContent('1 student is left off the list')
      expect(screen.getByTestId('classes-closed-notice')).not.toHaveTextContent('Only an admin')
      await userEvent.setup().click(screen.getByRole('button', { name: 'Mark anyway' }))
      expect(onToggleAnyway).toHaveBeenCalledOnce()
    })

    it('shows the roster for a make-up class, with a way back', () => {
      render(
        <AttendanceMarking
          courseId="CRS-01"
          sessionDate="2027-01-14"
          roster={[{ registerId: 42, name: 'Asha', status: null }]}
          closure={{ title: 'Pongal', canMarkAnyway: true, markingAnyway: true }}
          onToggleAnyway={vi.fn()}
        />,
      )
      expect(screen.getByTestId('classes-closed-notice')).toHaveTextContent('You are marking a make-up class')
      expect(screen.getByRole('button', { name: 'Stop marking this day' })).toBeInTheDocument()
      expect(within(screen.getByRole('table')).getByRole('button', { name: 'Present for Asha' })).toBeInTheDocument()
    })

    it('keeps a mark that was already there on the list', () => {
      render(
        <AttendanceMarking
          courseId="CRS-01"
          sessionDate="2027-01-14"
          roster={[{ registerId: 42, name: 'Asha', status: 'Present' }]}
          closure={closed}
          closedHidden={2}
        />,
      )
      expect(screen.getByTestId('classes-closed-notice')).toBeInTheDocument()
      expect(within(screen.getByRole('table')).getByRole('button', { name: 'Present for Asha' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })

    it('has no notice on an ordinary day', () => {
      render(
        <AttendanceMarking
          courseId="CRS-01"
          sessionDate="2027-01-13"
          roster={[{ registerId: 42, name: 'Asha', status: null }]}
        />,
      )
      expect(screen.queryByTestId('classes-closed-notice')).not.toBeInTheDocument()
    })
  })
})
