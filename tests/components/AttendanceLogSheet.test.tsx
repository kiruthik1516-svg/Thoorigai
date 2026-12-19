// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { AttendanceLogSheet, type AttendanceLogSheetProps } from '@/modules/students/components/AttendanceLogSheet'
import { AttendanceLogExport } from '@/modules/students/components/AttendanceLogExport'

afterEach(cleanup)

/** The sample sheet the academy supplied: 19 Nov – 19 Dec 2026, Monday–Saturday, 24 present and 3 absent. */
function sampleAttendance() {
  const days = (month: string, list: number[], status: string) =>
    list.map((d) => ({ sessionDate: `2026-${month}-${String(d).padStart(2, '0')}`, status }))
  return [
    ...days('11', [19, 21, 23, 24, 25, 26, 27, 28, 30], 'Present'),
    ...days('12', [1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 15, 16, 17, 18, 19], 'Present'),
    ...days('11', [20], 'Absent'),
    ...days('12', [10, 14], 'Absent'),
  ]
}

const intern: AttendanceLogSheetProps = {
  student: {
    registerId: 1052,
    name: 'S. Siva',
    course: 'Gen-AI',
    batch: '',
    batchStartDate: '2026-11-19',
    batchEndDate: '2026-12-19',
    classDays: [1, 2, 3, 4, 5, 6],
    phone: '9342452108',
  },
  attendance: sampleAttendance(),
  categoryName: 'Internship - II',
  courseDuration: '3 Months',
}

const summary = (label: string) => screen.getByText(label).parentElement as HTMLElement

describe('AttendanceLogSheet', () => {
  it('prints the internship sheet from the sample: details, totals and signature lines', () => {
    render(<AttendanceLogSheet {...intern} />)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Internship attendance log sheet')
    expect(screen.getAllByText('Internship – Gen-AI').length).toBeGreaterThan(0) // the badge and the program field
    const labels = ['Intern Name', 'Intern ID', 'Internship Program', 'Mobile No.']
    for (const label of labels) expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.getByText('S. Siva')).toBeInTheDocument()
    expect(screen.getByText('TAI-1052')).toBeInTheDocument()
    expect(screen.getByText('9342452108')).toBeInTheDocument()
    expect(screen.getByText('19/11/2026')).toBeInTheDocument()
    expect(screen.getByText('19/12/2026')).toBeInTheDocument()

    expect(within(summary('Total working days')).getByText('27')).toBeInTheDocument()
    expect(within(summary('Days present')).getByText('24')).toBeInTheDocument()
    expect(within(summary('Days absent')).getByText('3')).toBeInTheDocument()
    expect(within(summary('Attendance percentage')).getByText('88.9%')).toBeInTheDocument()

    expect(screen.getByText('Mentor Signatory')).toBeInTheDocument()
    expect(screen.getByText('Authorized Signatory')).toBeInTheDocument()
    expect(
      screen.getByText(/Official Internship Attendance Record • Issued solely by ThoorigAI Infotech LLP/),
    ).toBeInTheDocument()
    expect(screen.getByText(/Generated \d{2}\/\d{2}\/\d{4}/)).toBeInTheDocument()
  })

  it('draws one row per month with the day cells and per-month totals', () => {
    render(<AttendanceLogSheet {...intern} />)
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(3) // header, Nov 2026, Dec 2026
    const nov = within(rows[1])
    expect(nov.getByRole('rowheader')).toHaveTextContent('Nov 2026')
    expect(nov.getAllByRole('cell')).toHaveLength(33) // 31 days + present + absent
    expect(nov.getAllByTitle('Present')).toHaveLength(9)
    expect(nov.getAllByTitle('Absent')).toHaveLength(1)
    expect(within(rows[2]).getAllByTitle('Present')).toHaveLength(15)
    expect(within(rows[2]).getAllByTitle('Absent')).toHaveLength(2)
    expect(screen.getByText('P = Present')).toBeInTheDocument()
    expect(screen.getByText('S = Sunday')).toBeInTheDocument()
    expect(screen.queryByText(/Weekly off/)).not.toBeInTheDocument()
  })

  it('marks Saturdays W (weekly off) on a Monday–Friday batch and explains it', () => {
    render(<AttendanceLogSheet {...intern} student={{ ...intern.student, classDays: [1, 2, 3, 4, 5] }} />)
    expect(screen.getByText('W = Weekly off')).toBeInTheDocument()
    expect(screen.getByText('S = Sunday')).toBeInTheDocument()
    const dec = within(screen.getAllByRole('row')[2]).getAllByRole('cell')
    expect(dec[4]).toHaveTextContent('P') // 5 Dec is a Saturday, but a session was recorded: the record wins
    expect(dec[25]).toHaveTextContent('W') // 26 Dec is a Saturday with no session
  })

  it('uses student wording for a regular course', () => {
    render(
      <AttendanceLogSheet
        {...intern}
        categoryName="Elite"
        student={{ ...intern.student, course: 'Professional Course' }}
      />,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Attendance log sheet$/)
    for (const label of ['Student Name', 'Student ID', 'Course']) expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.queryByText('Intern Name')).not.toBeInTheDocument()
    expect(screen.getByText(/Official Attendance Record/)).toBeInTheDocument()
  })

  it('does not repeat "Internship" when the course name already has it', () => {
    render(<AttendanceLogSheet {...intern} student={{ ...intern.student, course: 'Internship Gen-AI' }} />)
    expect(screen.getAllByText('Internship Gen-AI').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Internship – Internship/)).not.toBeInTheDocument()
  })

  it('shows a dash for what is not known instead of inventing it', () => {
    render(
      <AttendanceLogSheet
        {...intern}
        attendance={[]}
        student={{ ...intern.student, phone: '0000000000', batchStartDate: undefined, batchEndDate: undefined }}
        courseDuration={undefined}
      />,
    )
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4) // phone, both dates, percentage
    expect(within(summary('Attendance percentage')).getByText('—')).toBeInTheDocument()
    expect(within(summary('Total working days')).getByText('0')).toBeInTheDocument()
  })

  it('continues a long course on a second sheet and signs only the last', () => {
    render(
      <AttendanceLogSheet
        {...intern}
        attendance={[]}
        student={{ ...intern.student, batchStartDate: '2026-01-05', batchEndDate: '2026-10-30' }}
      />,
    )
    const sheets = screen.getAllByRole('article')
    expect(sheets).toHaveLength(2) // ten months: eight on the first sheet, two on the next
    expect(within(sheets[0]).getAllByRole('row')).toHaveLength(9)
    expect(within(sheets[1]).getAllByRole('row')).toHaveLength(3)
    expect(within(sheets[0]).queryByText('Mentor Signatory')).not.toBeInTheDocument()
    expect(within(sheets[0]).queryByText('Total working days')).not.toBeInTheDocument()
    expect(within(sheets[1]).getByText('Mentor Signatory')).toBeInTheDocument()
    expect(within(sheets[1]).getByText('Total working days')).toBeInTheDocument()
    expect(within(sheets[1]).getByText(/continued/)).toBeInTheDocument()
    expect(within(sheets[0]).getByText(/Page 1 of 2/)).toBeInTheDocument()
    expect(within(sheets[1]).getByText(/Page 2 of 2/)).toBeInTheDocument()
  })
})

describe('AttendanceLogExport', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    document.title = 'Student record'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.className = ''
  })

  it('opens the sheet in a preview, names the PDF after the student, and tidies up when closed', async () => {
    const user = userEvent.setup()
    render(<AttendanceLogExport {...intern} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.querySelector('.attendance-log-print-portal')).toBeNull()

    await user.click(screen.getByRole('button', { name: /log sheet/i }))

    const dialog = screen.getByRole('dialog', { name: 'Attendance log sheet' })
    expect(within(dialog).getByRole('heading', { level: 1 })).toHaveTextContent('Internship attendance log sheet')
    // The browser names a saved PDF after the page title.
    expect(document.title).toBe('S. Siva - Attendance log sheet')
    // Printing (the button or Ctrl+P) prints this sheet, and only the print copy is shown on paper.
    expect(document.body).toHaveClass('printing-attendance-log')
    expect(document.querySelector('.attendance-log-print-portal .alog-page')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Close preview' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.title).toBe('Student record')
    expect(document.body).not.toHaveClass('printing-attendance-log')
    expect(document.querySelector('.attendance-log-print-portal')).toBeNull()
  })

  it('prints from the preview', async () => {
    const user = userEvent.setup()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<AttendanceLogExport {...intern} />)
    await user.click(screen.getByRole('button', { name: /log sheet/i }))
    await user.click(screen.getByRole('button', { name: /print \/ save pdf/i }))
    expect(print).toHaveBeenCalledOnce()
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    render(<AttendanceLogExport {...intern} />)
    await user.click(screen.getByRole('button', { name: /log sheet/i }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body).not.toHaveClass('printing-attendance-log')
  })
})
