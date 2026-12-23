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

  it('prints H for a day classes were closed and explains it in the legend', () => {
    // Fri 25 Dec 2026: a class day for Monday-to-Friday, with no session recorded.
    render(
      <AttendanceLogSheet
        {...intern}
        student={{ ...intern.student, classDays: [1, 2, 3, 4, 5] }}
        closedDays={['2026-12-25']}
      />,
    )
    expect(screen.getByText('H = Holiday (no class)')).toBeInTheDocument()
    const dec = within(screen.getAllByRole('row')[2]).getAllByRole('cell')
    expect(dec[24]).toHaveTextContent('H')
    expect(dec[24]).toHaveAttribute('title', 'Holiday: classes closed')
  })

  it('has no holiday line in the legend when nothing was closed', () => {
    render(<AttendanceLogSheet {...intern} />)
    expect(screen.queryByText(/Holiday \(no class\)/)).not.toBeInTheDocument()
  })

  it('puts the authorized signature on the authorized line, not the mentor line', () => {
    render(<AttendanceLogSheet {...intern} authorizedSignature="data:image/png;base64,sig" />)
    const image = screen.getByAltText('Authorized signature')
    expect(image).toHaveAttribute('src', 'data:image/png;base64,sig')
    expect(screen.getByText('Authorized Signatory').parentElement).toContainElement(image)
    expect(screen.getByText('Mentor Signatory').parentElement).not.toContainElement(image)
  })

  it('leaves both lines blank for signing by hand when there is no signature', () => {
    render(<AttendanceLogSheet {...intern} />)
    expect(screen.queryByRole('img', { name: /signature/i })).not.toBeInTheDocument()
  })

  it('prints the mentor and the authorized signatory under their own lines', () => {
    render(<AttendanceLogSheet {...intern} mentorName="Priya Raman" authorizedName="Wilson Jebaseelan" />)
    const mentor = screen.getByText('Mentor Signatory').parentElement as HTMLElement
    const authorized = screen.getByText('Authorized Signatory').parentElement as HTMLElement
    expect(within(mentor).getByText('Priya Raman')).toBeInTheDocument()
    expect(within(mentor).queryByText('Wilson Jebaseelan')).not.toBeInTheDocument()
    expect(within(authorized).getByText('Wilson Jebaseelan')).toBeInTheDocument()
    // A named sheet has room for the names; an unnamed one looks as it always did.
    expect(mentor.parentElement).toHaveClass('has-names')
  })

  it('names the mentor without a signature image: they sign by hand', () => {
    render(<AttendanceLogSheet {...intern} mentorName="Priya Raman" />)
    expect(screen.getByText('Priya Raman')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /signature/i })).not.toBeInTheDocument()
  })

  it('puts the mentor signature on the mentor line, and the authorized one on the authorized line', () => {
    render(
      <AttendanceLogSheet
        {...intern}
        mentorName="Priya Raman"
        mentorSignature="data:image/png;base64,mentor"
        authorizedName="Wilson Jebaseelan"
        authorizedSignature="data:image/png;base64,boss"
      />,
    )
    const mentor = screen.getByText('Mentor Signatory').parentElement as HTMLElement
    const authorized = screen.getByText('Authorized Signatory').parentElement as HTMLElement
    expect(within(mentor).getByAltText('Mentor signature')).toHaveAttribute('src', 'data:image/png;base64,mentor')
    expect(within(mentor).queryByAltText('Authorized signature')).not.toBeInTheDocument()
    expect(within(authorized).getByAltText('Authorized signature')).toHaveAttribute('src', 'data:image/png;base64,boss')
    expect(within(authorized).queryByAltText('Mentor signature')).not.toBeInTheDocument()
  })

  it('prints no names when none are chosen', () => {
    render(<AttendanceLogSheet {...intern} />)
    expect(screen.getByText('Mentor Signatory').parentElement?.parentElement).not.toHaveClass('has-names')
  })

  it('presses the company stamp between the two signature lines', () => {
    const { container } = render(<AttendanceLogSheet {...intern} />)
    const signatures = container.querySelector('.alog-signatures') as HTMLElement
    const [mentor, stamp, authorized] = Array.from(signatures.children)
    expect(mentor).toHaveTextContent('Mentor Signatory')
    expect(stamp).toHaveClass('alog-seal-slot')
    expect(authorized).toHaveTextContent('Authorized Signatory')
    // It is the same stamp the certificate carries, and it is decoration: screen readers skip it.
    expect(stamp).toHaveAttribute('aria-hidden', 'true')
    expect(stamp.querySelector('svg.seal.alog-seal')).not.toBeNull()
    expect(stamp.textContent).toContain('THOORIGAI INFOTECH LLP')
    expect(stamp.textContent).toContain('THOOTHUKKUDI-628002')
  })

  it('stamps the sheet that is signed, not the ones that continue', () => {
    const { container } = render(
      <AttendanceLogSheet
        {...intern}
        attendance={[]}
        student={{ ...intern.student, batchStartDate: '2026-01-05', batchEndDate: '2026-10-30' }}
      />,
    )
    const sheets = screen.getAllByRole('article')
    expect(sheets[0].querySelector('.alog-seal')).toBeNull()
    expect(sheets[1].querySelector('.alog-seal')).not.toBeNull()
    expect(container.querySelectorAll('.alog-seal')).toHaveLength(1)
  })

  it('stamps an unnamed, unsigned sheet too: the stamp does not depend on the names', () => {
    const { container } = render(<AttendanceLogSheet {...intern} />)
    expect(container.querySelector('.alog-signatures:not(.has-names) .alog-seal')).not.toBeNull()
  })

  it('grows the month rows on a short course and keeps them compact on a long one', () => {
    const { unmount } = render(<AttendanceLogSheet {...intern} />)
    expect(screen.getByRole('table')).toHaveStyle('--alog-row: 11mm') // two months
    unmount()
    render(
      <AttendanceLogSheet
        {...intern}
        attendance={[]}
        student={{ ...intern.student, batchStartDate: '2026-01-05', batchEndDate: '2026-10-30' }}
      />,
    )
    const tables = screen.getAllByRole('table')
    expect(tables[0]).toHaveStyle('--alog-row: 7mm') // a full sheet of eight months
    expect(tables[1]).toHaveStyle('--alog-row: 11mm') // the two months that continue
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

  it('prints the last recorded session as the date of completion when it is after the batch end', () => {
    // The batch ends 17 Dec, but the student is marked present on 18 and 19 Dec.
    const dec = (d: number) => ({ sessionDate: `2026-12-${String(d).padStart(2, '0')}`, status: 'Present' })
    render(
      <AttendanceLogSheet
        {...intern}
        attendance={[...sampleAttendance(), dec(18), dec(19)]}
        student={{ ...intern.student, batchEndDate: '2026-12-17' }}
      />,
    )
    const completion = screen.getByText('Date of Completion').nextElementSibling as HTMLElement
    expect(completion).toHaveTextContent('19/12/2026')
    expect(screen.queryByText('17/12/2026')).not.toBeInTheDocument()
  })

  it('keeps the batch end as the date of completion when nothing is recorded after it', () => {
    render(<AttendanceLogSheet {...intern} student={{ ...intern.student, batchEndDate: '2026-12-31' }} />)
    const completion = screen.getByText('Date of Completion').nextElementSibling as HTMLElement
    expect(completion).toHaveTextContent('31/12/2026')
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

describe('AttendanceLogExport: mentor and authorized signatory', () => {
  const ME = 'u-wilson'
  const TEAM = [
    { id: 'u-kiruthik', name: 'Kiruthik Kumar M', role: 'admin' },
    { id: 'u-pravin-m', name: 'Pravin Kumar', role: 'moderator' },
    { id: 'u-pravin-s', name: 'Pravin Kumar', role: 'staff' },
    { id: 'u-priya', name: 'Priya Raman', role: 'staff' },
    { id: 'u-wilson', name: 'Wilson Jebaseelan', role: 'admin' },
  ]
  const SIGNATORIES = [
    { name: 'Kiruthik Kumar M', document: 'invoice', image: 'data:image/png;base64,kiruthik' },
    { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
    { name: 'Christy Jenisha', document: 'certificate', image: 'data:image/png;base64,christy' },
    { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin' },
    { name: 'Priya Raman', document: 'certificate', image: 'data:image/png;base64,priya-certificate' },
    { name: 'Priya Raman', document: 'invoice', image: 'data:image/png;base64,priya-invoice' },
  ]
  const requests = vi.fn()
  let me = ME
  let teamStatus = 200

  beforeEach(() => {
    requests.mockReset()
    me = ME
    teamStatus = 200
    vi.stubGlobal('fetch', async (url: string) => {
      requests(url)
      if (url === '/api/team') {
        if (teamStatus !== 200) return new Response('{}', { status: teamStatus })
        return new Response(JSON.stringify({ data: { people: TEAM, me } }))
      }
      if (url === '/api/signatures') return new Response(JSON.stringify({ data: SIGNATORIES }))
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.className = ''
  })

  const open = async (props: Partial<React.ComponentProps<typeof AttendanceLogExport>> = {}) => {
    const user = userEvent.setup()
    render(<AttendanceLogExport {...intern} canSign {...props} />)
    await user.click(screen.getByRole('button', { name: /log sheet/i }))
    await screen.findByRole('combobox', { name: /mentor/i })
    return user
  }
  const options = (name: RegExp) =>
    within(screen.getByRole('combobox', { name }))
      .getAllByRole('option')
      .map((o) => o.textContent)
  // The preview and the copy the browser prints each carry what is chosen.
  const copies = (text: string) =>
    [...document.querySelectorAll('.alog-signer')].filter((el) => el.textContent === text)
  const signatures = () => screen.queryAllByAltText('Authorized signature')
  const mentorSignatures = () => screen.queryAllByAltText('Mentor signature')

  it('loads the team only when the preview is opened', async () => {
    const user = userEvent.setup()
    render(<AttendanceLogExport {...intern} canSign />)
    expect(requests).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /log sheet/i }))
    await screen.findByRole('combobox', { name: /mentor/i })
    expect(requests).toHaveBeenCalledWith('/api/team')
  })

  it('lets anyone on the team be the mentor, with their role to tell people of one name apart', async () => {
    await open()
    expect(options(/mentor/i)).toEqual([
      'No name',
      'Kiruthik Kumar M (Admin)',
      'Pravin Kumar (Moderator)',
      'Pravin Kumar (Staff)',
      'Priya Raman (Staff)',
      'Wilson Jebaseelan (Admin)',
    ])
  })

  it('lets only admins be the authorized signatory', async () => {
    await open()
    expect(options(/authorized/i)).toEqual(['No name', 'Kiruthik Kumar M', 'Wilson Jebaseelan'])
  })

  it('names the person exporting as mentor, and as authorized when they are an admin', async () => {
    await open()
    expect(screen.getByRole('combobox', { name: /mentor/i })).toHaveValue('u-wilson')
    expect(screen.getByRole('combobox', { name: /authorized/i })).toHaveValue('u-wilson')
    expect(copies('Wilson Jebaseelan')).toHaveLength(4) // mentor and authorized, in the preview and the print copy
  })

  it('does not make a non-admin the authorized signatory: an admin with a signature on file is offered', async () => {
    me = 'u-priya'
    await open()
    expect(screen.getByRole('combobox', { name: /mentor/i })).toHaveValue('u-priya')
    expect(screen.getByRole('combobox', { name: /authorized/i })).toHaveValue('u-kiruthik')
    expect(copies('Priya Raman')).toHaveLength(2)
    for (const image of await screen.findAllByAltText('Authorized signature'))
      expect(image).toHaveAttribute('src', 'data:image/png;base64,kiruthik')
  })

  it('names the authorized admin without a signature image when none is on file: the line is signed by hand', async () => {
    await open()
    expect(signatures()).toHaveLength(0) // Wilson has no signature on file
    expect(screen.getAllByText('Authorized Signatory')).toHaveLength(2)
  })

  it('switches the mentor and the authorized admin, or removes the name', async () => {
    const user = await open()
    await user.selectOptions(screen.getByRole('combobox', { name: /mentor/i }), 'u-priya')
    expect(copies('Priya Raman')).toHaveLength(2)

    const authorized = screen.getByRole('combobox', { name: /authorized/i })
    await user.selectOptions(authorized, 'u-kiruthik')
    expect(copies('Kiruthik Kumar M')).toHaveLength(2)
    for (const image of await screen.findAllByAltText('Authorized signature'))
      expect(image).toHaveAttribute('src', 'data:image/png;base64,kiruthik')

    await user.selectOptions(authorized, '')
    expect(copies('Kiruthik Kumar M')).toHaveLength(0)
    expect(signatures()).toHaveLength(0)
    await user.selectOptions(screen.getByRole('combobox', { name: /mentor/i }), '')
    expect(copies('Priya Raman')).toHaveLength(0)
  })

  it("signs the mentor line with the mentor's signature on file, a certificate one included", async () => {
    const user = await open()
    expect(mentorSignatures()).toHaveLength(0) // Wilson, the exporter, has none: a line to sign by hand

    await user.selectOptions(screen.getByRole('combobox', { name: /mentor/i }), 'u-pravin-m')
    const images = await screen.findAllByAltText('Mentor signature')
    expect(images).toHaveLength(2) // the preview and the print copy
    for (const image of images) expect(image).toHaveAttribute('src', 'data:image/png;base64,pravin')
    expect(copies('Pravin Kumar')).toHaveLength(2)
    expect(signatures()).toHaveLength(0) // the authorized line is untouched
  })

  it("uses a mentor's invoice signature before their certificate one, and nothing when they have none", async () => {
    me = 'u-priya'
    const user = await open()
    for (const image of await screen.findAllByAltText('Mentor signature'))
      expect(image).toHaveAttribute('src', 'data:image/png;base64,priya-invoice')

    await user.selectOptions(screen.getByRole('combobox', { name: /mentor/i }), 'u-wilson')
    expect(mentorSignatures()).toHaveLength(0)
    await user.selectOptions(screen.getByRole('combobox', { name: /mentor/i }), '')
    expect(mentorSignatures()).toHaveLength(0)
  })

  it('does not offer the old invoice signatories who are not admins here', async () => {
    await open()
    expect(screen.queryByRole('option', { name: 'Selva Prakash' })).not.toBeInTheDocument()
  })

  it('lets staff name a mentor and an admin, but asks for no signatures', async () => {
    me = 'u-priya'
    await open({ canSign: false })
    expect(requests).not.toHaveBeenCalledWith('/api/signatures')
    expect(options(/authorized/i)).toEqual(['No name', 'Kiruthik Kumar M', 'Wilson Jebaseelan'])
    expect(copies('Priya Raman')).toHaveLength(2) // the mentor
    expect(signatures()).toHaveLength(0)
    expect(mentorSignatures()).toHaveLength(0) // staff cannot read signatures: the mentor signs by hand
  })

  it('keeps the lines blank and the sheet usable when the team cannot be loaded', async () => {
    teamStatus = 500
    const user = userEvent.setup()
    render(<AttendanceLogExport {...intern} canSign />)
    await user.click(screen.getByRole('button', { name: /log sheet/i }))
    await vi.waitFor(() => expect(requests).toHaveBeenCalledWith('/api/team'))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getAllByText('Mentor Signatory')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /print \/ save pdf/i })).toBeEnabled()
  })
})
