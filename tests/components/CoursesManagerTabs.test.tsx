// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { CoursesManager } from '@/modules/courses/components/CoursesManager'
import type { Course, CourseCategory } from '@/lib/types'

const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace, refresh: vi.fn() }) }))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  push.mockClear()
  replace.mockClear()
  window.history.replaceState(null, '', '/')
})

const categories = [
  { id: 'a', name: 'Elite', duration: '3 Months' },
  { id: 'b', name: 'Essential', duration: '1.5 Months' },
] as CourseCategory[]
const course = (id: string, name: string, categoryId?: string) =>
  ({ id, name, fee: 1000, duration: '3 Months', categoryId }) as Course
const courses = [course('1', 'Alpha course', 'a'), course('2', 'Beta course', 'b'), course('3', 'Loose course')]
const props = { courses, categories, onSaveCourse: vi.fn(), onDeleteCourse: vi.fn(), gstRate: 18 }

describe('Courses category tabs', () => {
  it('switches tabs without loading a new page when every course is already here', async () => {
    const user = userEvent.setup()
    render(<CoursesManager {...props} allOnOnePage />)
    expect(screen.getByText('All courses (3)')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Essential/ }))
    expect(screen.getByText('Essential courses (1)')).toBeInTheDocument()
    expect(screen.getByText('Beta course')).toBeInTheDocument()
    expect(screen.queryByText('Alpha course')).not.toBeInTheDocument()
    expect(window.location.search).toContain('categoryId=b')
    expect(push).not.toHaveBeenCalled()

    await user.click(screen.getByRole('link', { name: 'Uncategorized' }))
    expect(screen.getByText('Uncategorized courses (1)')).toBeInTheDocument()
    expect(screen.getByText('Loose course')).toBeInTheDocument()
  })

  it('leaves the tabs as plain links when the list is paged by the server', async () => {
    const user = userEvent.setup()
    render(<CoursesManager {...props} totalCount={80} />)
    const link = screen.getByRole('link', { name: /Essential/ })
    expect(link).toHaveAttribute('href', expect.stringContaining('categoryId=b'))
    // Not intercepted: the click is left to the browser's own navigation.
    const notPrevented = link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(notPrevented).toBe(true)
    await user.keyboard('{Escape}')
  })
  it('drops columns that would only repeat themselves and says when a description is missing', async () => {
    const user = userEvent.setup()
    const withGst = [
      { ...course('1', 'Alpha course', 'a'), gstInclusive: true, categoryName: 'Elite' },
      { ...course('2', 'Beta course', 'b'), gstInclusive: true, categoryName: 'Essential', description: 'Hands-on' },
    ] as Course[]
    render(<CoursesManager {...props} courses={withGst} allOnOnePage />)
    expect(screen.getByRole('columnheader', { name: 'Category' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'GST' })).not.toBeInTheDocument()
    expect(screen.getAllByText('No description yet')).toHaveLength(1)

    await user.click(screen.getByRole('link', { name: /Essential/ }))
    expect(screen.queryByRole('columnheader', { name: 'Category' })).not.toBeInTheDocument()
    expect(screen.getByText('1 course')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Next' })).not.toBeInTheDocument()
  })
})
