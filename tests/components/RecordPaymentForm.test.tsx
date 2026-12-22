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
