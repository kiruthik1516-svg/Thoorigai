// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
import { ViewModeToggle } from '@/components/shared/ViewModeToggle'
import { CourseViewToggle } from '@/components/shared/CourseViewToggle'
import { SlidingTabList, tabState } from '@/components/shared/SlidingTabList'
import type { ViewMode } from '@/lib/view-mode'
import type { CourseView } from '@/lib/course-view'

// jsdom has no layout: give every element a position so the highlight has something to follow.
const offsets: Record<string, number> = {
  'Table view': 4,
  'Card view': 90,
  'My courses': 4,
  'All courses': 110,
  Marking: 4,
  Analytics: 80,
}
function fakeLayout() {
  const label = (el: HTMLElement) => el.getAttribute('aria-label') ?? el.textContent ?? ''
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get: function () {
      return offsets[label(this)] ?? 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get: () => 4 })
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 70 })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 28 })
}

beforeEach(() => {
  fakeLayout()
  document.cookie = 'course-view=; max-age=0; path=/'
})
afterEach(() => {
  cleanup()
  for (const key of ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]
})

const highlight = (container: HTMLElement) => container.querySelector<HTMLElement>('span[aria-hidden="true"]')!

function Table() {
  const [view, setView] = useState<ViewMode>('table')
  return <ViewModeToggle value={view} onChange={setView} />
}

describe('segmented toggles', () => {
  it('puts one highlight under the chosen button and glides it to the next choice', async () => {
    const user = userEvent.setup()
    const { container } = render(<Table />)
    expect(highlight(container).style.transform).toBe('translate(4px, 4px)')
    expect(highlight(container)).not.toHaveClass('transition-[transform,width,height]')

    await user.click(screen.getByRole('button', { name: 'Card view' }))
    expect(screen.getByRole('button', { name: 'Card view' })).toHaveAttribute('aria-pressed', 'true')
    expect(highlight(container).style.transform).toBe('translate(90px, 4px)')
    expect(highlight(container)).toHaveClass('transition-[transform,width,height]', 'motion-reduce:transition-none')
  })

  it('leaves the pressed button without its own background once the highlight is placed', () => {
    render(<Table />)
    const pressed = screen.getByRole('button', { name: 'Table view' })
    expect(pressed).toHaveClass('text-white')
    expect(pressed).not.toHaveClass('bg-[var(--g1)]')
  })

  it('works the same for the my-courses switch', async () => {
    const user = userEvent.setup()
    function Courses() {
      const [view, setView] = useState<CourseView>('mine')
      return <CourseViewToggle value={view} onChange={setView} />
    }
    const { container } = render(<Courses />)
    expect(highlight(container).style.transform).toBe('translate(4px, 4px)')
    await user.click(screen.getByRole('button', { name: 'All courses' }))
    expect(highlight(container).style.transform).toBe('translate(110px, 4px)')
  })

  it('still marks the pressed button when the browser cannot measure (no highlight yet)', () => {
    vi.spyOn(HTMLElement.prototype, 'querySelector').mockReturnValue(null)
    render(<Table />)
    expect(screen.getByRole('button', { name: 'Table view' })).toHaveClass('bg-[var(--g1)]')
    vi.restoreAllMocks()
  })

  it('glides a tab list highlight, and tabs paint their own fill until it is placed', async () => {
    const user = userEvent.setup()
    function Tabs() {
      const [tab, setTab] = useState('marking')
      return (
        <SlidingTabList value={tab} aria-label="Views">
          {(pill) => (
            <>
              {[
                ['marking', 'Marking'],
                ['analytics', 'Analytics'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={tabState(tab === id, pill).className}
                  style={tabState(tab === id, pill).style}
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </SlidingTabList>
      )
    }
    const { container } = render(<Tabs />)
    expect(highlight(container).style.transform).toBe('translate(4px, 4px)')
    // Placed, so the chosen tab has no fill of its own.
    expect(screen.getByRole('tab', { name: 'Marking' }).style.background).toBe('')
    await user.click(screen.getByRole('tab', { name: 'Analytics' }))
    expect(highlight(container).style.transform).toBe('translate(80px, 4px)')
    expect(highlight(container)).toHaveClass('transition-[transform,width,height]')
  })
})
