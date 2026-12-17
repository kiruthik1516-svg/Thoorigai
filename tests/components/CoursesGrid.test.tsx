// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { CoursesGrid } from '@/modules/courses/components/courses-manager/CoursesGrid'
import type { Course } from '@/lib/types'

afterEach(cleanup)

const course = { id: 'CRS-1', name: 'Data analytics', fee: 1000, duration: '3 Months', gstInclusive: true } as Course

describe('CoursesGrid', () => {
  it('opens the course from its name, and keeps the Materials link a separate control', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<CoursesGrid courses={[course]} gstRate={18} canUpdate onOpen={onOpen} />)

    // No control sits inside another one.
    expect(screen.queryByRole('button', { name: /Materials/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Materials/ }).closest('button, [role=button]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Data analytics' }))
    expect(onOpen).toHaveBeenCalledWith(course)

    onOpen.mockClear()
    await user.click(screen.getByRole('link', { name: /Materials/ }))
    expect(onOpen).not.toHaveBeenCalled()
  })
})
