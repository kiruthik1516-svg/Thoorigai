// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

let pathname = '/students'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

vi.mock('@/lib/brand', () => ({
  brand: { displayName: 'Thoorigai Infotech', shortName: 'Thoorigai', logoPath: '/logo.png' },
}))
vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}))

import { Sidebar } from '@/components/Sidebar'

afterEach(cleanup)

describe('Sidebar', () => {
  it('shows the main entries, with pages folded inside the groups', () => {
    pathname = '/'
    render(<Sidebar role="admin" />)
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    for (const name of ['Students', 'Courses', 'Finance', 'Team', 'Settings']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-expanded', 'false')
    }
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
  })

  it('opens the group holding the current page and marks the page', async () => {
    pathname = '/students/abc'
    const { container } = render(<Sidebar role="admin" />)
    expect(screen.getByRole('button', { name: 'Students' })).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('link', { name: 'Students' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Attendance' })).not.toHaveAttribute('aria-current')
    expect(container.querySelectorAll('.nav-pill')).toHaveLength(1)
  })

  it('opens one group at a time', async () => {
    pathname = '/students'
    render(<Sidebar role="admin" />)
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }))
    expect(screen.getByRole('button', { name: 'Finance' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Students' })).toHaveAttribute('aria-expanded', 'false')
    expect(await screen.findByRole('link', { name: 'Invoices' })).toHaveAttribute('href', '/invoices')
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }))
    expect(screen.getByRole('button', { name: 'Finance' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('holds every settings page for an admin, with no theme entry', async () => {
    pathname = '/settings/gst'
    render(<Sidebar role="admin" />)
    expect(await screen.findByRole('link', { name: 'GST settings' })).toHaveAttribute('aria-current', 'page')
    for (const name of ['User settings', 'Brand information', 'Users and roles', 'Signatures', 'Skill tags']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: /theme/i })).toBeNull()
  })

  it('turns a group with one page into a plain link, and hides pages the role may not open', () => {
    pathname = '/'
    render(<Sidebar role="staff" />)
    expect(screen.queryByRole('button', { name: 'Finance' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'User settings' })).toBeInTheDocument()
  })

  it('asks the shell to unfold the icon rail when a group is pressed there', () => {
    pathname = '/'
    const onRequestExpand = vi.fn()
    render(<Sidebar role="admin" collapsed onRequestExpand={onRequestExpand} />)
    fireEvent.click(screen.getByRole('button', { name: 'Courses' }))
    expect(onRequestExpand).toHaveBeenCalledTimes(1)
  })

  it('keeps entries reachable by name when folded to the icon rail', () => {
    pathname = '/'
    render(<Sidebar role="admin" collapsed />)
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' }).querySelector('.nav-label')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })

  it('calls onNavigate when a page is chosen (closes the phone drawer)', async () => {
    pathname = '/students'
    const onNavigate = vi.fn()
    render(<Sidebar role="admin" onNavigate={onNavigate} />)
    ;(await screen.findByRole('link', { name: 'Attendance' })).click()
    expect(onNavigate).toHaveBeenCalledTimes(1)
  })
})
