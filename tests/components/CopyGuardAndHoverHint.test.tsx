// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CopyGuard } from '@/components/CopyGuard'
import { HoverHint } from '@/components/HoverHint'
import { isCopyProtected } from '@/lib/copy-guard'

const route = vi.hoisted(() => ({ path: '/students' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.path }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('copy guard', () => {
  it('protects record screens and leaves course screens alone', () => {
    for (const path of ['/', '/students', '/students/1000', '/invoices/record', '/settings/users']) {
      expect(isCopyProtected(path)).toBe(true)
    }
    for (const path of ['/courses', '/materials', '/daily-updates', '/settings/profile', '/students-guide']) {
      expect(isCopyProtected(path)).toBe(false)
    }
  })

  it('blocks copying page text but not form fields', () => {
    route.path = '/students'
    render(
      <>
        <CopyGuard />
        <p>9344543849</p>
        <input aria-label="Phone" />
      </>,
    )
    // fireEvent returns false when the default action was prevented.
    expect(fireEvent.copy(screen.getByText('9344543849'))).toBe(false)
    expect(fireEvent.copy(screen.getByLabelText('Phone'))).toBe(true)
  })

  it('allows copying on an unprotected screen', () => {
    route.path = '/courses'
    render(
      <>
        <CopyGuard />
        <p>Data Engineering</p>
      </>,
    )
    expect(fireEvent.copy(screen.getByText('Data Engineering'))).toBe(true)
  })
})

describe('hover hint', () => {
  it('shows the title in its own box and puts the attribute back afterwards', () => {
    vi.useFakeTimers()
    render(
      <>
        <HoverHint />
        <button title="Sign out">x</button>
      </>,
    )
    const button = screen.getByRole('button')

    fireEvent.pointerOver(button)
    expect(button.hasAttribute('title')).toBe(false)
    act(() => vi.advanceTimersByTime(250))
    expect(screen.getByRole('tooltip').textContent).toBe('Sign out')

    fireEvent.pointerOut(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(button.getAttribute('title')).toBe('Sign out')
  })
})
