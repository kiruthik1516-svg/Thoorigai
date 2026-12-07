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
  it('marks the current page and shows one highlight', () => {
    pathname = '/students/abc'
    const { container } = render(<Sidebar role="admin" />)
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Courses' })).not.toHaveAttribute('aria-current')
    expect(container.querySelectorAll('.nav-pill')).toHaveLength(1)
  })

  it('keeps the settings pages put away until Settings is pressed, then marks the current one', async () => {
    pathname = '/settings/gst'
    render(<Sidebar role="admin" />)
    const toggle = screen.getByRole('button', { name: 'Settings' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'GST settings' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('link', { name: 'GST settings' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'User settings' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /theme/i })).toBeNull()
  })

  it('opens from the Settings row, and Escape or the overlay put it away again', async () => {
    pathname = '/students'
    const { container } = render(<Sidebar role="admin" />)
    const toggle = screen.getByRole('button', { name: 'Settings' })
    fireEvent.click(toggle)
    expect(await screen.findByRole('link', { name: 'GST settings' })).toHaveAttribute('href', '/settings/gst')
    expect(container.querySelector('.sub-overlay')).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(container.querySelector('.sub-overlay') as Element)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('only offers the settings pages the role may open', async () => {
    pathname = '/settings/user'
    render(<Sidebar role="staff" />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('link', { name: 'User settings' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Users and roles' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Brand information' })).toBeNull()
  })

  it('asks the shell to unfold the icon rail when Settings is pressed there', () => {
    pathname = '/students'
    const onRequestExpand = vi.fn()
    render(<Sidebar role="admin" collapsed onRequestExpand={onRequestExpand} />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(onRequestExpand).toHaveBeenCalledTimes(1)
  })

  it('only lists pages the role may read', () => {
    pathname = '/'
    render(<Sidebar role="staff" />)
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Students' })).toBeInTheDocument()
  })

  it('keeps every item reachable by name when folded to the icon rail', () => {
    pathname = '/students'
    render(<Sidebar role="admin" collapsed />)
    expect(screen.getByRole('link', { name: 'Students' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    // The visible text is hidden from assistive tech; the accessible name comes from aria-label instead.
    expect(screen.getByRole('link', { name: 'Students' }).querySelector('.nav-label')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })

  it('calls onNavigate when a link is chosen (closes the phone drawer)', () => {
    pathname = '/'
    const onNavigate = vi.fn()
    render(<Sidebar role="admin" onNavigate={onNavigate} />)
    screen.getByRole('link', { name: 'Courses' }).click()
    expect(onNavigate).toHaveBeenCalledTimes(1)
  })
})
