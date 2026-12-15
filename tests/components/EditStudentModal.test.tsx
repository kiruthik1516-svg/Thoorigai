// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { EditStudentModal } from '@/modules/students/components/student-detail/EditStudentModal'
import type { Course, Student } from '@/lib/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const courses = [
  { id: 'elite', name: 'Elite Course', fee: 25000, gstInclusive: true },
  { id: 'pro', name: 'Professional Course', fee: 42000, gstInclusive: false },
] as Course[]

const student = {
  registerId: 1001,
  name: 'Asha',
  course: 'Elite Course',
  batch: '2026-06-01',
  total: 20000,
  paid: 5000,
  phone: '9876543210',
  status: 'Pending',
} as Student

function stubFetch() {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: {} }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const sentBody = (fetchMock: ReturnType<typeof stubFetch>) =>
  JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))

describe('EditStudentModal', () => {
  it('edits marital status with a selectable control', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch()
    render(<EditStudentModal student={student} courses={courses} canEditFee={false} onClose={vi.fn()} />)

    await user.selectOptions(screen.getByLabelText('Marital status'), 'Married')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(sentBody(fetchMock)).toEqual({ maritalStatus: 'Married' })
  })

  it('warns that an issued certificate keeps the old name', async () => {
    const user = userEvent.setup()
    render(<EditStudentModal student={student} courses={courses} canEditFee={false} hasCertificate onClose={vi.fn()} />)
    expect(screen.queryByTestId('certificate-name-warning')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/Full name/), ' K')
    expect(screen.getByTestId('certificate-name-warning')).toHaveTextContent('revoke it and issue a new one')
  })

  it('sets the fee to the new course fee with GST when an admin changes the course', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch()
    render(<EditStudentModal student={student} courses={courses} canEditFee gstRate={18} onClose={vi.fn()} />)
    const fee = screen.getByLabelText(/Tuition fee/)
    expect(fee).toHaveValue(20000)

    await user.selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    expect(fee).toHaveValue(49560)
    expect(screen.getByText(/Fee set to the new course's fee/)).toBeInTheDocument()

    // Going back restores the student's own fee.
    await user.selectOptions(screen.getByLabelText(/^Course/), 'Elite Course')
    expect(fee).toHaveValue(20000)

    await user.selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(sentBody(fetchMock)).toEqual({ course: 'Professional Course', total: 49560 })
  })

  it('tells staff the fee follows the course and never sends a fee', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch()
    render(
      <EditStudentModal
        student={{ ...student, total: 0, paid: 0, moneyHidden: true }}
        courses={courses}
        canEditFee={false}
        onClose={vi.fn()}
      />,
    )
    expect(screen.queryByLabelText(/Tuition fee/)).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    expect(screen.getByText("The fee changes to the new course's fee.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(sentBody(fetchMock)).toEqual({ course: 'Professional Course' })
  })

  it('shows moderators the new fee', async () => {
    const user = userEvent.setup()
    stubFetch()
    render(<EditStudentModal student={student} courses={courses} canEditFee={false} gstRate={18} onClose={vi.fn()} />)
    await user.selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    expect(screen.getByText(/The fee becomes ₹49,560/)).toBeInTheDocument()
  })

  it('shows the end date, follows a new start date, and does not send it unless it is typed in', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch()
    const dated = { ...student, batchStartDate: '2026-12-21', batchEndDate: '2027-03-21' } as Student
    const timed = courses.map((c) => ({ ...c, duration: '3 Months' })) as Course[]
    render(<EditStudentModal student={dated} courses={timed} canEditFee={false} onClose={vi.fn()} />)
    const end = screen.getByLabelText(/Batch end date/)
    expect(end).toHaveValue('2027-03-21')

    fireEvent.change(screen.getByLabelText(/Batch start date/), { target: { value: '2027-01-05' } })
    expect(end).toHaveValue('2027-04-05')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    // The database works out the new end date itself, so the client sends only the start date.
    expect(sentBody(fetchMock)).toEqual({ batchStartDate: '2027-01-05' })
  })

  it('sends a typed end date, and null when it is cleared to go back to automatic', async () => {
    const user = userEvent.setup()
    const dated = { ...student, batchStartDate: '2026-12-21', batchEndDate: '2027-03-21' } as Student
    const timed = courses.map((c) => ({ ...c, duration: '3 Months' })) as Course[]

    const first = stubFetch()
    const { unmount } = render(
      <EditStudentModal student={dated} courses={timed} canEditFee={false} onClose={vi.fn()} />,
    )
    fireEvent.change(screen.getByLabelText(/Batch end date/), { target: { value: '2027-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(sentBody(first)).toEqual({ batchEndDate: '2027-05-01' })
    unmount()

    const second = stubFetch()
    render(<EditStudentModal student={dated} courses={timed} canEditFee={false} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Batch end date/), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(sentBody(second)).toEqual({ batchEndDate: null })
  })

  it('edits the class days and sends them only when changed', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch()
    render(
      <EditStudentModal
        student={{ ...student, classDays: [1, 2, 3, 4, 5] }}
        courses={courses}
        canEditFee={false}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: 'Saturday' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(sentBody(fetchMock)).toEqual({ classDays: [1, 2, 3, 4, 5, 6] })
  })
})
