// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { EditUserModal } from '@/modules/shared/components/user-roles/EditUserModal'
import type { UserDetailsPayload, UserProfile } from '@/modules/shared/components/user-roles/model'

// Staff see every course unless an admin or moderator limits them to their assigned ones (decision 2026-12-05).

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
afterEach(cleanup)

const user = (overrides: Partial<UserProfile>): UserProfile => ({
  id: '11111111-1111-4111-8111-111111111111',
  full_name: 'Guest Trainer',
  role: 'staff',
  created_at: null,
  ...overrides,
})

function renderModal(target: UserProfile, onSave = vi.fn(async (payload: UserDetailsPayload) => void payload)) {
  render(
    <EditUserModal
      user={target}
      currentUserId="me"
      revokingUserId={null}
      deletingUserId={null}
      onClose={vi.fn()}
      onSave={onSave}
      onRevokeAccess={vi.fn()}
      onRequestDisable={vi.fn()}
    />,
  )
  return onSave
}

describe('Course access in Edit user', () => {
  it('starts on all courses and saves a limit to assigned courses', async () => {
    const onSave = renderModal(user({}))
    expect(screen.getByRole('group', { name: 'Course access' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /All courses/ })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: /Only assigned courses/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save User Details' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ courseScope: 'assigned' }))
  })

  it('shows a limited trainer as limited, and can open them back up', async () => {
    const onSave = renderModal(user({ course_scope: 'assigned' }))
    expect(screen.getByRole('radio', { name: /Only assigned courses/ })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: /All courses/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save User Details' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ courseScope: 'all' }))
  })

  it.each(['admin', 'moderator', 'pending'] as const)('is not offered for a %s account', async (role) => {
    const onSave = renderModal(user({ role }))
    expect(screen.queryByRole('group', { name: 'Course access' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save User Details' }))
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('courseScope')
  })
})
