// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))

import { UserSettingsView } from '@/modules/settings/components/UserSettingsView'

// The Signature card asks for the person's own signature (and an admin's list asks for the team's) when it opens.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json({ data: url === '/api/admin/signatures' ? { signatures: [] } : { signature: null } }),
    ),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const profile = {
  id: 'u1',
  fullName: 'Priya Raman',
  role: 'moderator' as const,
  createdAt: '2026-12-05T10:00:00Z',
  signInEmail: 'priya@example.com',
  contactDetails: {},
  metadata: {},
}

describe('UserSettingsView', () => {
  it('has a jump link for every section, and each one exists on the page', () => {
    const { container } = render(<UserSettingsView initialProfile={profile} />)
    const links = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('#'))
    expect(links.map((link) => link.textContent)).toEqual([
      'Account',
      'Contact',
      'Work details',
      'Signature',
      'Security',
    ])
    for (const link of links) {
      expect(container.querySelector(link.getAttribute('href')!)).not.toBeNull()
    }
  })

  it('shows the role and sign-in email once, in the header, and says how they change', () => {
    render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getAllByText('priya@example.com')).toHaveLength(1)
    expect(screen.getByText(/is set by an admin/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage roles' })).toHaveAttribute('href', '/settings/users')
  })

  it('has no Appearance section: the theme panel is opened from the top bar', () => {
    const { container } = render(<UserSettingsView initialProfile={profile} />)
    expect(container.querySelector('#appearance')).toBeNull()
    expect(screen.queryByRole('button', { name: /open theme settings/i })).not.toBeInTheDocument()
  })

  it('shows everyone only their own signature, with a way in to the team signatures for an admin alone', () => {
    const { unmount } = render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByRole('heading', { name: 'Signature' })).toBeInTheDocument()
    expect(screen.getByText('Your signature')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'open Signatures' })).not.toBeInTheDocument()
    unmount()
    render(<UserSettingsView initialProfile={{ ...profile, role: 'admin' }} />)
    expect(screen.getByText('Your signature')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'open Signatures' })).toHaveAttribute('href', '/settings/signatures')
    // Approving and the signatures kept by name moved to Settings > Signatures; nothing about the team is fetched here.
    expect(screen.queryByText('Team signatures')).not.toBeInTheDocument()
    expect(screen.queryByText('Signatures by name')).not.toBeInTheDocument()
    const asked = vi.mocked(fetch).mock.calls.map(([url]) => String(url))
    expect(asked).not.toContain('/api/admin/signatures')
    expect(asked).not.toContain('/api/admin/signatories')
  })

  it('groups the password and sessions cards under one Security heading', () => {
    render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Change password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeInTheDocument()
  })
})
