// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

const openSettings = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', openSettings }) }))

import { UserSettingsView } from '@/modules/settings/components/UserSettingsView'

afterEach(cleanup)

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

  it('groups the password and sessions cards under one Security heading', () => {
    render(<UserSettingsView initialProfile={profile} />)
    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Change password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeInTheDocument()
  })
})
