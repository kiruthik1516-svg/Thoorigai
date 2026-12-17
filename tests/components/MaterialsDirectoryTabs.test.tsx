// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { MaterialsDirectory, type MaterialCourseItem } from '@/modules/materials/components/MaterialsDirectory'
import type { CourseCategory } from '@/lib/types'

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
})

const categories = [
  { id: 'a', name: 'Elite', duration: '3 Months' },
  { id: 'b', name: 'Essential', duration: '1.5 Months' },
] as CourseCategory[]
const course = (id: string, name: string, categoryId: string): MaterialCourseItem => ({
  id,
  name,
  duration: '3 Months',
  categoryId,
  categoryName: categoryId === 'a' ? 'Elite' : 'Essential',
  materialsCount: 0,
})
const courses = [course('1', 'Alpha course', 'a'), course('2', 'Beta course', 'b'), course('3', 'Gamma course', 'b')]

describe('Course materials category tabs', () => {
  it.each(['table', 'grid'] as const)(
    'shows one list at a time in %s view, however often the tab changes',
    async (view) => {
      const user = userEvent.setup()
      const { container } = render(<MaterialsDirectory courses={courses} categories={categories} initialView={view} />)
      const lists = () => container.querySelectorAll('table, .grid')

      for (const name of [/Elite/, /Essential/, /All courses/, /Elite/]) {
        await user.click(screen.getByRole('button', { name }))
        expect(lists()).toHaveLength(1)
      }
      expect(screen.getAllByText('Alpha course').length).toBeGreaterThan(0)
      expect(screen.queryByText('Beta course')).not.toBeInTheDocument()
    },
  )
})
