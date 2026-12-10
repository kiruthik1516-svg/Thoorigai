// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

const mocks = vi.hoisted(() => ({ create: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push, back: vi.fn() }) }))
vi.mock('@/lib/query/mutations', () => ({ useCreateStudentMutation: () => ({ mutateAsync: mocks.create }) }))
// The real form is tested on its own; here it only needs to hand over a student.
vi.mock('@/modules/students/components/AddStudent', () => ({
  AddStudent: ({ onSave }: { onSave: (student: { name: string; phone: string }) => Promise<void> }) => (
    <button onClick={() => void onSave({ name: 'Bala', phone: '9876543210' }).catch(() => {})}>Register</button>
  ),
}))
import { NewStudentForm } from '@/modules/students/components/NewStudentForm'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function stubSearch(found: unknown[]) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: found }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const asha = { registerId: 1001, name: 'Asha', course: 'Web', phone: '9876543210' }

describe('NewStudentForm', () => {
  it('warns about a phone number already on record, and saves only if told to', async () => {
    const fetchMock = stubSearch([asha])
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    mocks.create.mockResolvedValue({ data: { data: { registerId: 1002 } } })
    const user = userEvent.setup()
    render(<NewStudentForm courses={[]} gstRate={18} />)

    await user.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce())
    expect(confirm.mock.calls[0][0]).toContain('Asha (TAI-1001, Web) already has this phone number')
    expect(fetchMock).toHaveBeenCalledWith('/api/students?search=9876543210&page=1&pageSize=10', expect.anything())
    expect(mocks.create).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/students/1002'))
    expect(mocks.create).toHaveBeenCalledOnce()
  })

  it('does not warn on a retry, where the match may be the student the first try saved', async () => {
    stubSearch([])
    const confirm = vi.fn()
    vi.stubGlobal('confirm', confirm)
    mocks.create.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ data: { data: { registerId: 1002 } } })
    const user = userEvent.setup()
    render(<NewStudentForm courses={[]} gstRate={18} />)
    await user.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce())

    const search = stubSearch([asha])
    await user.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2))
    expect(search).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    // The same key both times, so the server enrols the student once.
    expect(mocks.create.mock.calls[1][0].idempotencyKey).toBe(mocks.create.mock.calls[0][0].idempotencyKey)
  })
})
