// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { AddStudent } from '@/modules/students/components/AddStudent'
import type { Course } from '@/lib/types'

afterEach(cleanup)

describe('AddStudent', () => {
  it('shows validation and submits a valid new student', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<AddStudent onClose={vi.fn()} onSave={onSave} />)
    expect(screen.getByLabelText(/Student Name/)).toBeRequired()
    expect(screen.getByLabelText(/^Mobile Number/i)).toBeRequired()
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.type(screen.getByLabelText(/Tuition Fee/), '25000')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Asha Kumar', phone: '9876543210', total: 25000 }),
    )
  })

  it('enrols at the fee with GST included and keeps the first payment method', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    const courses = [
      { id: 'pro', name: 'Professional Course', fee: 42000, gstInclusive: false },
      { id: 'elite', name: 'Elite Course', fee: 25000, gstInclusive: true },
    ] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={onSave} gstRate={18} />)
    // Priced before GST: the student's fee is 42,000 + 18% = 49,560.
    expect(screen.getByLabelText(/Tuition Fee/)).toHaveValue(49560)
    await user.selectOptions(screen.getByLabelText(/^Course/), 'Elite Course')
    expect(screen.getByLabelText(/Tuition Fee/)).toHaveValue(25000)

    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    expect(screen.queryByLabelText('Paid by')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/Initial Payment/), '5000')
    await user.selectOptions(screen.getByLabelText('Paid by'), 'Cash')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ course: 'Elite Course', total: 25000, paid: 5000, paymentMethod: 'Cash' }),
    )
  })

  it('sends the first payment as parts when it was made in more than one way', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<AddStudent onClose={vi.fn()} onSave={onSave} />)
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.type(screen.getByLabelText(/Tuition Fee/), '25000')
    await user.type(screen.getByLabelText(/Initial Payment/), '6000')
    await user.click(screen.getByRole('button', { name: 'Split' }))

    // Half and half to start; the method picker for one method is replaced by the rows.
    expect(screen.queryByLabelText('Paid by')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Amount for payment method 1')).toHaveValue(3000)
    expect(screen.getByLabelText('Amount for payment method 2')).toHaveValue(3000)

    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    const saved = onSave.mock.calls[0][0]
    expect(saved).toMatchObject({
      paid: 6000,
      paymentParts: [
        { method: 'UPI', amount: 3000 },
        { method: 'Cash', amount: 3000 },
      ],
    })
    expect(saved).not.toHaveProperty('paymentMethod')
  })

  it('does not save a split that does not add up to the initial payment', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<AddStudent onClose={vi.fn()} onSave={onSave} />)
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.type(screen.getByLabelText(/Tuition Fee/), '25000')
    await user.type(screen.getByLabelText(/Initial Payment/), '6000')
    await user.click(screen.getByRole('button', { name: 'Split' }))
    const last = screen.getByLabelText('Amount for payment method 2')
    await user.clear(last)
    await user.type(last, '1000')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))

    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getAllByText('₹2,000 is still to be allocated.').length).toBeGreaterThan(0)
  })

  it('shows the estimated end date from the batch start date and the course length', async () => {
    const courses = [
      { id: 'intern', name: 'Internship', fee: 10000, gstInclusive: true, duration: '3 Months' },
      { id: 'pro', name: 'Professional Course', fee: 42000, gstInclusive: true, duration: '6 Months' },
    ] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} />)
    const start = screen.getByLabelText(/Batch Start Date/)
    fireEvent.change(start, { target: { value: '2026-12-21' } })
    const note = screen.getByTestId('estimated-batch-end')
    // The first course in the list is selected: Internship, 3 months. 21 Mar 2027 is a Sunday: Monday–Friday classes end on the Friday.
    expect(note).toHaveTextContent('Estimated end date: 19 Mar 2027 (Fri)')
    expect(note).toHaveTextContent('21 Mar 2027 is a Sun')
    await userEvent.setup().selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    // 21 Jun 2027 is a Monday, so it stands.
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('Estimated end date: 21 Jun 2027 (Mon)')
  })

  it('skips the days the calendar closes classes and says why', () => {
    const courses = [
      { id: 'intern', name: 'Internship', fee: 10000, gstInclusive: true, duration: '3 Months' },
    ] as Course[]
    // Fri 19 Mar 2027 is a closed day: the Sunday 21 Mar end moves back past the weekend and past the holiday.
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} closedDays={['2027-03-19']} />)
    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    const note = screen.getByTestId('estimated-batch-end')
    expect(note).toHaveTextContent('Estimated end date: 18 Mar 2027 (Thu)')
    expect(note).toHaveTextContent('21 Mar 2027 is a Sun')
    expect(note).toHaveTextContent('skipping the days classes are closed')
  })

  it('names a closed day when the course length itself lands on one', () => {
    const courses = [
      { id: 'pro', name: 'Professional Course', fee: 42000, gstInclusive: true, duration: '6 Months' },
    ] as Course[]
    // 21 Jun 2027 is a Monday that is closed: the end is the Friday before.
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} closedDays={['2027-06-21']} />)
    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    const note = screen.getByTestId('estimated-batch-end')
    expect(note).toHaveTextContent('Estimated end date: 18 Jun 2027 (Fri)')
    expect(note).toHaveTextContent('21 Jun 2027 is a day classes are closed, so it moves back to the last class day')
  })

  it('says the end date waits for the course length when it is not known', () => {
    const courses = [{ id: 'x', name: 'Flexible', fee: 1000, gstInclusive: true, duration: 'Flexible' }] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} />)
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('once the course length is known')
  })

  it('sends a custom end date from a length in days, at the same fee', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    const courses = [
      { id: 'intern', name: 'Internship', fee: 1500, gstInclusive: true, duration: '3 Months' },
    ] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    await user.click(screen.getByRole('button', { name: 'Custom end date' }))
    await user.type(screen.getByLabelText('Custom length'), '20')
    // 20 days from Monday 21 Dec is Sunday 10 Jan: the last class day before it is Friday 8 Jan.
    expect(screen.getByTestId('custom-end-result')).toHaveTextContent('Ends 8 Jan 2027')
    expect(screen.getByTestId('custom-end-result')).toHaveTextContent('the course would end 19 Mar 2027')
    expect(screen.getByLabelText('Custom end date')).toHaveValue('2027-01-08')

    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ batchStartDate: '2026-12-21', batchEndDate: '2027-01-08', total: 1500 }),
    )
  })

  it('sends a picked custom end date, and nothing when the course length is used', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    const courses = [{ id: 'i', name: 'Internship', fee: 1500, gstInclusive: true, duration: '3 Months' }] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    await user.click(screen.getByRole('button', { name: 'Custom end date' }))
    fireEvent.change(screen.getByLabelText('Custom end date'), { target: { value: '2027-02-01' } })
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ batchEndDate: '2027-02-01' }))

    await user.click(screen.getByRole('button', { name: 'Use the course length' }))
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave.mock.calls.at(-1)?.[0]).not.toHaveProperty('batchEndDate')
  })

  it('asks for a length or date, and blocks an end before the start', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<AddStudent onClose={vi.fn()} onSave={onSave} />)
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.type(screen.getByLabelText(/Tuition Fee/), '1500')
    await user.click(screen.getByRole('button', { name: 'Custom end date' }))
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(screen.getByText('Enter how long this batch runs, or pick its end date.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('Custom end date'), { target: { value: '2026-12-01' } })
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    // The date picker refuses a day before the start (the browser blocks the submit).
    expect(screen.getByLabelText('Custom end date')).toBeInvalid()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('moves the end date with the class days, and sends them', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    const courses = [{ id: 'i', name: 'Internship', fee: 1500, gstInclusive: true, duration: '3 Months' }] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText(/Batch Start Date/), { target: { value: '2026-12-21' } })
    // Monday–Friday by default.
    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('Estimated end date: 19 Mar 2027 (Fri)')

    await user.click(screen.getByRole('button', { name: 'Saturday' }))
    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('Estimated end date: 20 Mar 2027 (Sat)')

    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ classDays: [1, 2, 3, 4, 5, 6] }))
  })

  it('keeps at least one class day', async () => {
    const user = userEvent.setup()
    render(<AddStudent onClose={vi.fn()} onSave={vi.fn()} />)
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
      await user.click(screen.getByRole('button', { name: day }))
    }
    // Friday is the last one left, so it stays.
    expect(screen.getByRole('button', { name: 'Friday' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Mon–Sat' }))
    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('opens a text box for "Other" and saves what was typed', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<AddStudent onClose={vi.fn()} onSave={onSave} />)
    expect(screen.queryByLabelText('City or town name')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('City'), 'Other')
    await user.type(screen.getByLabelText('City or town name'), ' Kayalpatnam ')
    // Left blank, the choice itself is saved.
    await user.selectOptions(screen.getByLabelText('State'), 'Other')
    await user.type(screen.getByLabelText(/Student Name/), 'Asha Kumar')
    await user.type(screen.getByLabelText(/^Mobile Number/i), '9876543210')
    await user.type(screen.getByLabelText(/Tuition Fee/), '2400')
    await user.click(screen.getByRole('button', { name: 'Register Student' }))
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ country: 'India', state: 'Other', city: 'Kayalpatnam' }),
    )
  })
})
