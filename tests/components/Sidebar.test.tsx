// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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

  it('has one Settings entry, active anywhere under /settings, and no theme button or settings sub-links', () => {
    pathname = '/settings/gst'
    render(<Sidebar role="admin" />)
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: /theme/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /GST settings|Users and roles|Skill tags/ })).toBeNull()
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
