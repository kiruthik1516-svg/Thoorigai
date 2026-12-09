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

  it('shows the estimated end date from the batch start date and the course length', async () => {
    const courses = [
      { id: 'intern', name: 'Internship', fee: 10000, gstInclusive: true, duration: '3 Months' },
      { id: 'pro', name: 'Professional Course', fee: 42000, gstInclusive: true, duration: '6 Months' },
    ] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} />)
    const start = screen.getByLabelText(/Batch Start Date/)
    fireEvent.change(start, { target: { value: '2026-12-21' } })
    const note = screen.getByTestId('estimated-batch-end')
    // The first course in the list is selected: Internship, 3 months.
    expect(note).toHaveTextContent('Estimated end date: 21 Mar 2027')
    await userEvent.setup().selectOptions(screen.getByLabelText(/^Course/), 'Professional Course')
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('21 Jun 2027')
  })

  it('says the end date waits for the course length when it is not known', () => {
    const courses = [{ id: 'x', name: 'Flexible', fee: 1000, gstInclusive: true, duration: 'Flexible' }] as Course[]
    render(<AddStudent courses={courses} onClose={vi.fn()} onSave={vi.fn()} />)
    expect(screen.getByTestId('estimated-batch-end')).toHaveTextContent('once the course length is known')
  })
})
