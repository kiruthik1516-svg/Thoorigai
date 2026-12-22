// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

const mocks = vi.hoisted(() => ({ record: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, back: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/lib/query/mutations', () => ({ useRecordPaymentMutation: () => ({ mutateAsync: mocks.record }) }))
import { RecordPaymentForm } from '@/modules/payments/components/RecordPaymentForm'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

// Owes 6,000, so the amount starts at 6,000 and the form is open on that student.
const bala = {
  id: 's1',
  registerId: 1001,
  name: 'Bala',
  course: 'Web',
  batch: 'Morning',
  total: 6000,
  paid: 0,
  phone: '9876543210',
}

function renderForm() {
  mocks.record.mockResolvedValue({ data: { invoice: 'INV00000001' } })
  return render(<RecordPaymentForm initialStudent={bala} students={[bala]} courses={[]} gstRate={18} />)
}

const sentBody = () => (mocks.record.mock.calls[0][0] as { body: Record<string, unknown> }).body

async function confirmPayment(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Review & Record Payment/ }))
  await user.click(await screen.findByRole('button', { name: /Confirm & Record/ }))
  await waitFor(() => expect(mocks.record).toHaveBeenCalledOnce())
}

describe('RecordPaymentForm: a payment made in more than one way', () => {
  it('sends an ordinary payment with its method and reference, and no parts', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(screen.getByLabelText(/UTR \/ Reference Number/), 'UTR-1')
    await confirmPayment(user)

    expect(sentBody()).toMatchObject({ studentId: 1001, amount: 6000, method: 'UPI', transactionId: 'UTR-1' })
    expect(sentBody()).not.toHaveProperty('parts')
  })

  it('starts half and half, and sends one payment with a part per method', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))

    expect(screen.getByLabelText('Amount for payment method 1')).toHaveValue(3000)
    expect(screen.getByLabelText('Amount for payment method 2')).toHaveValue(3000)
    expect(screen.getByText('₹6,000 of ₹6,000 allocated')).toBeInTheDocument()
    // Each way keeps its own reference, so the one-reference field is gone.
    expect(screen.queryByLabelText(/UTR \/ Reference Number/)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Reference for payment method 1'), 'UTR-900')
    await confirmPayment(user)

    const body = sentBody()
    expect(body).toMatchObject({
      studentId: 1001,
      amount: 6000,
      parts: [
        { method: 'UPI', amount: 3000, transactionId: 'UTR-900' },
        { method: 'Cash', amount: 3000 },
      ],
    })
    expect(body).not.toHaveProperty('method')
    expect(body).not.toHaveProperty('transactionId')
  })

  it('lets the last method take what the others leave', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))

    const first = screen.getByLabelText('Amount for payment method 1')
    await user.clear(first)
    await user.type(first, '2500')
    expect(screen.getByLabelText('Amount for payment method 2')).toHaveValue(3500)

    // Changing the whole payment keeps the split adding up too.
    const total = screen.getByLabelText(/Payment Amount/)
    await user.clear(total)
    await user.type(total, '5000')
    expect(screen.getByLabelText('Amount for payment method 2')).toHaveValue(2500)
    expect(screen.getByText('₹5,000 of ₹5,000 allocated')).toBeInTheDocument()
  })

  it('does not review a split that does not add up, and says what is missing', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))

    const last = screen.getByLabelText('Amount for payment method 2')
    await user.clear(last)
    await user.type(last, '1000')
    expect(screen.getAllByText('₹2,000 is still to be allocated.').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: /Review & Record Payment/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mocks.record).not.toHaveBeenCalled()
  })

  it('shows the share left, and how much too much, as the methods are changed', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))
    const last = screen.getByLabelText('Amount for payment method 2')
    await user.clear(last)
    await user.type(last, '3500')

    expect(screen.getByText('₹6,500 of ₹6,000 allocated')).toBeInTheDocument()
    expect(screen.getByText('The methods add up to ₹500 more than the payment.')).toBeInTheDocument()

    await user.clear(last)
    await user.type(last, '3000')
    expect(screen.getByText('Adds up')).toBeInTheDocument()
  })

  it('adds a method up to five, removes down to two, and lists each way when confirming', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))

    const add = screen.getByRole('button', { name: /Add another method/ })
    await user.click(add)
    await user.click(add)
    await user.click(add)
    expect(screen.getByLabelText('Payment method 5')).toBeInTheDocument()
    expect(add).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Remove payment method 5' }))
    await user.click(screen.getByRole('button', { name: 'Remove payment method 4' }))
    await user.click(screen.getByRole('button', { name: 'Remove payment method 3' }))
    expect(screen.queryByLabelText('Payment method 3')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove payment method 2' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /Review & Record Payment/ }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Paid by')
    expect(dialog).toHaveTextContent('UPI')
    expect(dialog).toHaveTextContent('Cash')
  })

  it('goes back to one method when the split is turned off', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))
    expect(screen.getByLabelText('Payment method 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'One method' }))

    expect(screen.queryByLabelText('Payment method 1')).not.toBeInTheDocument()
    await confirmPayment(user)
    expect(sentBody()).toMatchObject({ method: 'UPI', amount: 6000 })
    expect(sentBody()).not.toHaveProperty('parts')
  })
})

describe('RecordPaymentForm: the page around the amount', () => {
  it('says what the payment does to the balance, where the amount is typed', async () => {
    const user = userEvent.setup()
    renderForm()
    const amount = screen.getByLabelText(/Payment Amount/)

    // Starts at the full balance, which clears it.
    expect(screen.getByText('This clears the balance in full.')).toBeInTheDocument()
    await user.clear(amount)
    expect(screen.getByText('₹6,000 is due.')).toBeInTheDocument()
    await user.type(amount, '2500')
    expect(screen.getByText('₹3,500 will be left to pay after this.')).toBeInTheDocument()
    await user.clear(amount)
    await user.type(amount, '7000')
    expect(screen.getByText('That is more than the ₹6,000 due.')).toBeInTheDocument()
    expect(amount).toBeInvalid()
    // The sidebar says how far over, not "Cleared".
    expect(screen.getByText('Balance', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Over by ₹1,000')
  })

  it('opens the review on Enter in the amount, and not for a missing amount', async () => {
    const user = userEvent.setup()
    renderForm()
    const amount = screen.getByLabelText(/Payment Amount/)
    await user.clear(amount)
    await user.type(amount, '{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.type(amount, '1500{Enter}')
    expect(await screen.findByRole('dialog')).toHaveTextContent('Confirm Fee Payment Recording')
  })

  it('shows what is being recorded first and keeps the GST rows folded until asked', async () => {
    const user = userEvent.setup()
    renderForm()
    // The sidebar leads with the total, the student and the balance left.
    expect(screen.getByText('GST 18% included')).toBeInTheDocument()
    expect(screen.getByText('Student', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Bala TAI-1001')
    expect(screen.getByText('Cleared')).toBeInTheDocument()
    expect(screen.queryByText('Taxable base value')).not.toBeInTheDocument()

    const gst = screen.getByRole('button', { name: 'GST details' })
    expect(gst).toHaveAttribute('aria-expanded', 'false')
    await user.click(gst)
    expect(gst).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Taxable base value')).toBeInTheDocument()
    expect(screen.getByText('CGST (9%)')).toBeInTheDocument()
  })

  it('lists each way of a split in the sidebar, with its amount', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Split' }))
    const first = screen.getByLabelText('Amount for payment method 1')
    await user.clear(first)
    await user.type(first, '2500')

    const paidBy = screen.getByText('Paid by').closest('div') as HTMLElement
    expect(paidBy).toHaveTextContent('UPI')
    expect(paidBy).toHaveTextContent('₹2,500')
    expect(paidBy).toHaveTextContent('Cash')
    expect(paidBy).toHaveTextContent('₹3,500')
  })

  it('marks the chosen method card, so it is not only a colour', async () => {
    const user = userEvent.setup()
    renderForm()
    const upi = screen.getByRole('button', { name: /UPI \/ QR/ })
    const cash = screen.getByRole('button', { name: /Cash in Counter/ })
    expect(upi).toHaveAttribute('aria-pressed', 'true')
    expect(cash).toHaveAttribute('aria-pressed', 'false')
    await user.click(cash)
    expect(cash).toHaveAttribute('aria-pressed', 'true')
    expect(upi).toHaveAttribute('aria-pressed', 'false')
  })

  it('puts the cursor in the amount after a student is picked', async () => {
    const user = userEvent.setup()
    mocks.record.mockResolvedValue({ data: {} })
    render(<RecordPaymentForm students={[bala]} courses={[]} gstRate={18} />)
    await user.click(screen.getByRole('button', { name: /Bala/ }))
    expect(screen.getByLabelText(/Payment Amount/)).toHaveFocus()
  })
})

describe('RecordPaymentForm: choosing the student', () => {
  const paidUp = { ...bala, id: 's2', registerId: 1002, name: 'Chitra', course: 'Design', total: 1000, paid: 1000 }

  function renderPicker(props: Partial<React.ComponentProps<typeof RecordPaymentForm>> = {}) {
    mocks.record.mockResolvedValue({ data: {} })
    return render(<RecordPaymentForm students={[bala, paidUp]} courses={[]} gstRate={18} {...props} />)
  }

  afterEach(() => {
    document.cookie = 'record-payment-view=; path=/; max-age=0'
  })

  it('lists the students as cards until the table is chosen, and remembers the choice', async () => {
    const user = userEvent.setup()
    renderPicker()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Bala/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Table view' }))
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Table view' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.cookie).toContain('record-payment-view=table')

    await user.click(screen.getByRole('button', { name: 'Card view' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(document.cookie).toContain('record-payment-view=grid')
  })

  it('starts as a table when the saved choice says so', () => {
    renderPicker({ initialPickerView: 'table' })
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('shows each student with what they have paid and what is due', () => {
    renderPicker({ initialPickerView: 'table' })
    const row = screen.getByRole('row', { name: /Bala/ })
    expect(row).toHaveTextContent('TAI-1001')
    expect(row).toHaveTextContent('Web')
    expect(row).toHaveTextContent('₹0 / ₹6,000')
    expect(row).toHaveTextContent('₹6,000')
  })

  it('picks the student from a click anywhere on the row, and from the keyboard', async () => {
    const user = userEvent.setup()
    renderPicker({ initialPickerView: 'table' })
    await user.click(screen.getByRole('cell', { name: 'Web' }))
    expect(screen.getByLabelText(/Payment Amount/)).toHaveValue(6000)
    cleanup()

    renderPicker({ initialPickerView: 'table' })
    screen.getByRole('button', { name: /Bala/ }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByLabelText(/Payment Amount/)).toHaveValue(6000)
  })

  it('applies the same filters to the table: dues only, all students, and the search', async () => {
    const user = userEvent.setup()
    renderPicker({ initialPickerView: 'table' })
    // Only students with dues to begin with.
    expect(screen.getByRole('row', { name: /Bala/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Chitra/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'All students' }))
    expect(screen.getByRole('row', { name: /Chitra/ })).toHaveTextContent('Fully paid')

    await user.type(screen.getByLabelText(/Search by student name/), 'chit')
    expect(screen.queryByRole('row', { name: /Bala/ })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Chitra/ })).toBeInTheDocument()
  })

  it('says so when nothing matches, in either view', async () => {
    const user = userEvent.setup()
    renderPicker({ initialPickerView: 'table' })
    await user.type(screen.getByLabelText(/Search by student name/), 'zzz')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('No students found matching \u201czzz\u201d.')).toBeInTheDocument()
  })

  it('says nobody owes anything, instead of an empty search, when the dues list is empty', () => {
    renderPicker({ students: [paidUp] })
    expect(screen.getByText('No students have a balance due.')).toBeInTheDocument()
  })
})

describe('RecordPaymentForm: the instalment and the quick amounts', () => {
  it('never asks which instalment this is, and sends none, so the server numbers it', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(screen.queryByLabelText(/Instalment milestone/)).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByText(/Next one \(automatic\)/)).not.toBeInTheDocument()

    await confirmPayment(user)
    expect(sentBody()).not.toHaveProperty('paymentType')
  })

  it('shows Full Balance as chosen only while the amount is the full balance', async () => {
    const user = userEvent.setup()
    renderForm()
    const full = screen.getByRole('button', { name: /Full Balance/ })
    const half = screen.getByRole('button', { name: /50% Balance/ })
    // The amount starts at the whole balance.
    expect(full).toHaveAttribute('aria-pressed', 'true')
    expect(half).toHaveAttribute('aria-pressed', 'false')

    // Part of it, such as 3,000 of 6,000 owed: that is the 50% share, not the full payment.
    await user.click(half)
    expect(half).toHaveAttribute('aria-pressed', 'true')
    expect(full).toHaveAttribute('aria-pressed', 'false')

    // An amount that is none of the presets leaves them all unchosen.
    await user.clear(screen.getByLabelText(/Payment Amount/))
    await user.type(screen.getByLabelText(/Payment Amount/), '4000')
    expect(full).toHaveAttribute('aria-pressed', 'false')
    expect(half).toHaveAttribute('aria-pressed', 'false')

    await user.click(full)
    expect(screen.getByLabelText(/Payment Amount/)).toHaveValue(6000)
    expect(full).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('RecordPaymentForm: the student header', () => {
  const partPaid = { ...bala, paid: 4000 }
  const paidUp = { ...bala, paid: 6000 }

  it('puts Change student beside Student profile, and it opens the student list', async () => {
    const user = userEvent.setup()
    mocks.record.mockResolvedValue({ data: {} })
    render(<RecordPaymentForm initialStudent={partPaid} students={[partPaid]} courses={[]} gstRate={18} />)
    const change = screen.getByRole('button', { name: 'Change student' })
    const profile = screen.getByRole('link', { name: 'Student profile' })
    expect(change.parentElement).toBe(profile.parentElement)

    await user.click(change)
    expect(screen.getByLabelText(/Search by student name/)).toBeInTheDocument()
    // Choosing is under way, so there is nothing more to change.
    expect(screen.queryByRole('button', { name: 'Change student' })).not.toBeInTheDocument()
  })

  it('shows what is still unpaid in amber, and no amber once it is all paid', () => {
    mocks.record.mockResolvedValue({ data: {} })
    render(<RecordPaymentForm initialStudent={partPaid} students={[partPaid]} courses={[]} gstRate={18} />)
    const bar = screen.getByRole('progressbar', { name: 'Fees collected' })
    expect(bar).toHaveAttribute('aria-valuenow', '67')
    expect(bar).toHaveClass('bg-amber-400')
    cleanup()

    render(<RecordPaymentForm initialStudent={paidUp} students={[paidUp]} courses={[]} gstRate={18} />)
    const done = screen.getByRole('progressbar', { name: 'Fees collected' })
    expect(done).toHaveAttribute('aria-valuenow', '100')
    expect(done).not.toHaveClass('bg-amber-400')
  })
})
