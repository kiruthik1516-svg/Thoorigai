// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { StaffReportsView } from '@/modules/reports/components/StaffReportsView'
import type { AcademicReportData, AttendanceReportItem } from '@/modules/reports/service'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

afterEach(cleanup)

let seq = 0
const mark = (
  studentId: string,
  status: AttendanceReportItem['status'],
  course: { courseId: string; courseName: string },
): AttendanceReportItem => ({
  id: `m${++seq}`,
  sessionDate: `2026-11-0${(seq % 9) + 1}`,
  status,
  studentId,
  studentName: studentId === 's1' ? 'Asha K' : 'Ravi M',
  studentRegisterId: studentId === 's1' ? 9001 : 9002,
  ...course,
})

const fullStack = { courseId: 'c1', courseName: 'Full Stack' }
const design = { courseId: 'c2', courseName: 'Design' }

const data: AcademicReportData = {
  attendanceRecords: [
    mark('s1', 'Absent', fullStack),
    mark('s1', 'Absent', fullStack),
    mark('s1', 'Present', fullStack),
    mark('s2', 'Present', design),
  ],
  assessmentRecords: [
    {
      id: 'q1',
      title: 'Quiz 1',
      courseId: 'c1',
      courseName: 'Full Stack',
      maxScore: 50,
      assessmentDate: '2026-11-05',
      resultsCount: 1,
      avgScore: 35,
      avgPercent: 70,
      passCount: 1,
      failCount: 0,
    },
    {
      id: 'q2',
      title: 'Quiz 2',
      courseId: 'c2',
      courseName: 'Design',
      maxScore: 50,
      assessmentDate: '2026-11-06',
      resultsCount: 1,
      avgScore: 5,
      avgPercent: 10,
      passCount: 0,
      failCount: 1,
    },
  ],
  resultRecords: [
    { id: 'r1', assessmentId: 'q1', studentId: 's1', studentName: 'Asha K', studentRegisterId: 9001, score: 35 },
    { id: 'r2', assessmentId: 'q2', studentId: 's2', studentName: 'Ravi M', studentRegisterId: 9002, score: 5 },
  ],
}

function renderView() {
  return render(
    <StaffReportsView
      students={[]}
      academicData={data}
      dateRange={{ start: '2026-11-01', end: '2026-11-30' }}
      onDateRangeChange={() => {}}
    />,
  )
}

describe('StaffReportsView', () => {
  it('opens on the per-course summary', () => {
    renderView()
    expect(screen.getByRole('button', { name: /by course \(2\)/i })).toHaveAttribute('aria-pressed', 'true')

    const row = screen.getByRole('button', { name: 'Full Stack' }).closest('tr')!
    expect(within(row).getByText('33%')).toBeInTheDocument() // 1 of 3 attended
    expect(within(row).getByText('70%')).toBeInTheDocument() // average score
    expect(within(row).getByText('100%')).toBeInTheDocument() // pass rate
    const cells = within(row).getAllByRole('cell')
    expect(cells[cells.length - 1]).toHaveTextContent('1') // At Risk: Asha
  })

  it('shows the chart panels', () => {
    renderView()
    for (const heading of ['Attendance trend', 'Attendance vs score', 'Score distribution', 'Attendance by status']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }
  })

  it('filters to a course when its name is clicked', async () => {
    const user = userEvent.setup()
    renderView()
    await user.click(screen.getByRole('button', { name: 'Design' }))
    expect(screen.getByRole('combobox', { name: /filter by course/i })).toHaveValue('c2')
    expect(screen.getByRole('button', { name: /by course \(1\)/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Full Stack' })).not.toBeInTheDocument()
  })

  it('lists students at risk for attendance or for scores, with the reason', async () => {
    const user = userEvent.setup()
    renderView()
    await user.click(screen.getByRole('button', { name: /at risk \(2\)/i }))

    const asha = screen.getByRole('button', { name: 'Asha K' }).closest('tr')!
    expect(within(asha).getByText('Low attendance')).toBeInTheDocument()
    expect(within(asha).queryByText('Low scores')).not.toBeInTheDocument()

    // Ravi has only one session (too few to judge attendance) but averages 10%.
    const ravi = screen.getByRole('button', { name: 'Ravi M' }).closest('tr')!
    expect(within(ravi).getByText('Low scores')).toBeInTheDocument()
    expect(within(ravi).queryByText('Low attendance')).not.toBeInTheDocument()
  })

  it('opens a student drill-down with their results and sessions, and closes it', async () => {
    const user = userEvent.setup()
    renderView()
    await user.click(screen.getByRole('button', { name: /at risk/i }))
    await user.click(screen.getByRole('button', { name: 'Ravi M' }))

    const dialog = screen.getByRole('dialog', { name: /ravi m/i })
    expect(within(dialog).getByText('Quiz 2')).toBeInTheDocument()
    expect(within(dialog).getByText('5 / 50')).toBeInTheDocument()
    expect(within(dialog).getByText(/sessions \(1\)/i)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /profile/i })).toHaveAttribute('href', '/students/9002')

    await user.click(within(dialog).getByRole('button', { name: /close student details/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
