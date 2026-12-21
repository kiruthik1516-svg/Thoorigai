// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

const openSettings = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', openSettings }) }))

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
      'Appearance',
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

  it('opens the theme panel from the appearance section and names the current theme', () => {
    render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByText(/Right now: dark/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /open theme settings/i }))
    expect(openSettings).toHaveBeenCalledTimes(1)
  })

  it('has a Signature section for everyone, with the team approvals only for an admin', async () => {
    const { unmount } = render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByRole('heading', { name: 'Signature' })).toBeInTheDocument()
    expect(screen.getByText('Your signature')).toBeInTheDocument()
    expect(screen.queryByText('Team signatures')).not.toBeInTheDocument()
    unmount()
    render(<UserSettingsView initialProfile={{ ...profile, role: 'admin' }} />)
    expect(await screen.findByText('Team signatures')).toBeInTheDocument()
  })

  it('groups the password and sessions cards under one Security heading', () => {
    render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Change password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeInTheDocument()
  })
})
