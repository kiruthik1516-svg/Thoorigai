// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { UserRoles } from '@/modules/shared/components/UserRoles'
import { CertificateTableRow, type CertificateRowItem } from '@/modules/certificates/components/CertificateTableRow'
import type { UserProfile } from '@/modules/shared/components/user-roles/model'

// Moderators must not be shown controls the server refuses them (found on the live site, 2026-12-04):
// the audit log links, the admin-only removal list, and revoking a certificate.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

const fetchMock = vi.fn(async (url: string) => {
  if (url.startsWith('/api/admin/invite-codes')) return new Response(JSON.stringify({ data: [] }), { status: 200 })
  if (url === '/api/admin/users/remove') {
    return new Response(JSON.stringify({ data: { incomplete: [] } }), { status: 200 })
  }
  throw new Error(`unexpected fetch ${url}`)
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const users: UserProfile[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Asha Admin',
    role: 'admin',
    created_at: '2026-10-09T20:00:00Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    full_name: 'Sam Staff',
    role: 'staff',
    created_at: '2026-10-01T00:00:00Z',
  },
]

describe('Users and roles', () => {
  it('gives a moderator no audit-log links and does not ask for the admin-only removal list', async () => {
    render(<UserRoles users={users} currentUserId="mod-1" actorRole="moderator" />)
    await screen.findByText('Sam Staff')
    expect(screen.queryByRole('link', { name: /activity/i })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/admin/users/remove')
  })

  it('locks the admin row for a moderator and still lets them manage staff', async () => {
    render(<UserRoles users={users} currentUserId="mod-1" actorRole="moderator" />)
    expect(await screen.findByLabelText('Role for Asha Admin')).toBeDisabled()
    expect(screen.getByLabelText('Role for Sam Staff')).toBeEnabled()
  })

  it('keeps the audit-log links and the removal list for admins', async () => {
    render(<UserRoles users={users} currentUserId="admin-1" actorRole="admin" />)
    expect(await screen.findAllByRole('link', { name: /activity/i })).toHaveLength(2)
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/admin/users/remove')
  })

  it('shows account dates on the India calendar, the same on the server and in the browser', async () => {
    render(<UserRoles users={users} currentUserId="admin-1" actorRole="admin" />)
    // 20:00 UTC on 9 Oct is already 10 Oct in India.
    expect(await screen.findByText('10 Oct 2026')).toBeInTheDocument()
  })
})

describe('Certificates table', () => {
  const certificate: CertificateRowItem = {
    id: '44444444-4444-4444-8444-444444444444',
    certificate_id: 'TAI-2026-1043',
    student_register_id: 1043,
    student_name: 'Aashni L',
    course_name: 'Internship',
    issue_date: '2026-11-20',
    verification_code: 'ABCD1234',
  }

  const renderRow = (canRevoke: boolean) =>
    render(
      <table>
        <tbody>
          <CertificateTableRow certificate={certificate} categoryName="Internship" canRevoke={canRevoke} />
        </tbody>
      </table>,
    )

  it('offers Revoke to admins only', () => {
    renderRow(false)
    expect(screen.queryByRole('button', { name: /revoke/i })).not.toBeInTheDocument()
    cleanup()
    renderRow(true)
    expect(screen.getByRole('button', { name: /revoke/i })).toBeInTheDocument()
  })
})
