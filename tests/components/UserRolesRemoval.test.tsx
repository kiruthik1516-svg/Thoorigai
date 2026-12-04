// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { UserRoles } from '@/modules/shared/components/UserRoles'
import type { UserProfile } from '@/modules/shared/components/user-roles/model'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

const stuckId = '00000000-0000-4000-8000-000000000106'
const leaverId = '22222222-2222-4222-8222-222222222222'

const leaver: UserProfile = {
  id: leaverId,
  full_name: 'Ravi Leaver',
  role: 'pending',
  created_at: '2026-01-01T00:00:00Z',
  disabled_at: '2026-11-30T00:00:00Z',
}

/** Remove endpoint responses, consumed in order; invite codes always load empty. */
let removeResponses: { status: number; body: unknown }[] = []
let incompleteFromServer: { id: string; removedAt: string }[] = []
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url.startsWith('/api/admin/invite-codes')) return new Response(JSON.stringify({ data: [] }), { status: 200 })
  if (url === '/api/admin/users/remove' && !init?.method) {
    return new Response(JSON.stringify({ data: { incomplete: incompleteFromServer } }), { status: 200 })
  }
  if (url === '/api/admin/users/remove') {
    const next = removeResponses.shift() ?? { status: 200, body: { data: { removed: true } } }
    return new Response(JSON.stringify(next.body), { status: next.status })
  }
  throw new Error(`unexpected fetch ${url}`)
})

const releaseFailed = (userId: string) => ({
  status: 409,
  body: {
    error: {
      code: 'CONFLICT',
      message: 'The account was cleared but its sign-in email could not be released yet.',
      details: { stage: 'release-email', userId },
    },
  },
})

beforeEach(() => {
  removeResponses = []
  incompleteFromServer = []
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('UserRoles: incomplete removals', () => {
  it('lists a stuck removal and finishes it on Retry', async () => {
    const user = userEvent.setup()
    render(
      <UserRoles
        users={[]}
        currentUserId="admin-1"
        actorRole="admin"
        incompleteRemovals={[{ id: stuckId, removedAt: '2026-12-02T12:10:43Z' }]}
      />,
    )
    const notice = screen.getByRole('region', { name: /removal incomplete \(1\)/i })
    await user.click(within(notice).getByRole('button', { name: /retry removal of account ending 000106/i }))

    const post = fetchMock.mock.calls.find(
      ([url, init]) => url === '/api/admin/users/remove' && init?.method === 'POST',
    )
    expect(JSON.parse(String(post![1]!.body))).toEqual({ userId: stuckId })
    expect(screen.queryByRole('region', { name: /removal incomplete/i })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/removal finished/i)
  })

  it('loads stuck removals from the server when the page does not pass them', async () => {
    incompleteFromServer = [{ id: stuckId, removedAt: '2026-12-02T12:10:43Z' }]
    render(<UserRoles users={[]} currentUserId="admin-1" actorRole="admin" />)
    expect(await screen.findByRole('region', { name: /removal incomplete \(1\)/i })).toBeInTheDocument()
  })

  it('keeps the account listed with the error when the retry fails again', async () => {
    const user = userEvent.setup()
    removeResponses = [releaseFailed(stuckId)]
    render(
      <UserRoles
        users={[]}
        currentUserId="admin-1"
        actorRole="admin"
        incompleteRemovals={[{ id: stuckId, removedAt: '2026-12-02T12:10:43Z' }]}
      />,
    )
    await user.click(screen.getByRole('button', { name: /retry removal/i }))
    expect(screen.getByRole('region', { name: /removal incomplete \(1\)/i })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be released/i)
  })

  it('moves a user into the notice when only the email step of a removal fails', async () => {
    const user = userEvent.setup()
    removeResponses = [releaseFailed(leaverId)]
    render(<UserRoles users={[leaver]} currentUserId="admin-1" actorRole="admin" />)

    await user.click(screen.getByRole('button', { name: /remove permanently/i }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /remove permanently/i }))

    expect(screen.queryByText('Ravi Leaver')).not.toBeInTheDocument()
    const notice = screen.getByRole('region', { name: /removal incomplete \(1\)/i })
    expect(within(notice).getByText(/…222222/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be released/i)
  })

  it('keeps the user in the list when the removal is refused outright', async () => {
    const user = userEvent.setup()
    removeResponses = [
      { status: 409, body: { error: { code: 'CONFLICT', message: 'Disable the account before removing it' } } },
    ]
    render(<UserRoles users={[leaver]} currentUserId="admin-1" actorRole="admin" />)
    await user.click(screen.getByRole('button', { name: /remove permanently/i }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /remove permanently/i }))

    expect(screen.getAllByText('Ravi Leaver').length).toBeGreaterThan(0)
    expect(screen.queryByRole('region', { name: /removal incomplete/i })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/disable the account/i)
  })
})
