// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { CourseCategoriesManager } from '@/modules/courses/components/CourseCategoriesManager'
import type { CourseCategory } from '@/lib/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const existing = [
  { id: 'c1', name: 'Elite', duration: '3 Months', courseCount: 2 },
  { id: 'c2', name: 'Essential', duration: '1.5 Months', courseCount: 0 },
] as CourseCategory[]

describe('CourseCategoriesManager', () => {
  it('offers month lengths only', async () => {
    const user = userEvent.setup()
    render(<CourseCategoriesManager initialCategories={existing} />)
    await user.click(screen.getByRole('button', { name: /Add Category/ }))
    const picks = screen.getAllByRole('button').map((b) => b.textContent)
    for (const month of ['1 Month', '1.5 Months', '2 Months', '3 Months', '4 Months', '6 Months']) {
      expect(picks).toContain(month)
    }
    expect(picks.some((text) => /week/i.test(text ?? ''))).toBe(false)
  })

  it('adds a created category to the list (the API wraps it in data)', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { id: 'c3', name: 'Internship', duration: '1 Month', courseCount: 0 } }), {
          status: 201,
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<CourseCategoriesManager initialCategories={existing} />)
    await user.click(screen.getByRole('button', { name: /Add Category/ }))
    await user.type(screen.getByPlaceholderText(/Essential or Elite/), 'Internship')
    await user.click(screen.getByRole('button', { name: '1 Month' }))
    await user.click(screen.getByRole('button', { name: 'Create Category' }))
    expect(await screen.findByText('Internship')).toBeInTheDocument()
    expect(screen.getByText('Configured Categories (3)')).toBeInTheDocument()
  })

  it('shows the duplicate-name message from the server and keeps the form open', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: { code: 'CONFLICT', message: 'A category named "Elite" already exists. Choose a different name.' },
            }),
            { status: 409 },
          ),
      ),
    )
    render(<CourseCategoriesManager initialCategories={existing} />)
    await user.click(screen.getByRole('button', { name: /Add Category/ }))
    await user.type(screen.getByPlaceholderText(/Essential or Elite/), 'Elite')
    await user.click(screen.getByRole('button', { name: 'Create Category' }))
    expect(
      await screen.findByText('A category named "Elite" already exists. Choose a different name.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('updates a renamed category in the list', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: { id: 'c1', name: 'Elite Plus', duration: '4 Months' } }), {
            status: 200,
          }),
      ),
    )
    render(<CourseCategoriesManager initialCategories={existing} />)
    await user.click(screen.getAllByTitle('Edit Category')[0])
    const name = screen.getByDisplayValue('Elite')
    await user.clear(name)
    await user.type(name, 'Elite Plus')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(await screen.findByText('Elite Plus')).toBeInTheDocument()
  })
})
