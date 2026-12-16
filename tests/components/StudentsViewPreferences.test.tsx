// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { StudentsView } from '@/modules/students/components/StudentsView'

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
  document.cookie = 'students-view=; max-age=0; path=/'
})

const base = { students: [], totalCount: 0, page: 1, pageSize: 15, today: '2026-12-09' }

describe('StudentsView preferences', () => {
  it('opens on the remembered view and the running filter', () => {
    render(<StudentsView {...base} initialView="grid" />)
    expect(screen.getByRole('button', { name: 'Card view' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Batch status')).toHaveValue('running')
  })

  it('remembers a new choice in a cookie', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} />)
    await user.click(screen.getByRole('button', { name: 'Card view' }))
    expect(document.cookie).toContain('students-view=grid')
    await user.click(screen.getByRole('button', { name: 'Table view' }))
    expect(document.cookie).toContain('students-view=table')
  })

  it('leaves the default batch out of the link', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} selectedBatch="ended" />)
    await user.selectOptions(screen.getByLabelText('Batch status'), 'running')
    expect(push.mock.calls[0][0]).not.toContain('batch=')
  })

  it('looks at every batch for the eligible list, and goes back when it is dropped', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} />)
    await user.selectOptions(screen.getByLabelText('Certificate eligibility'), 'eligible')
    expect(push.mock.calls[0][0]).toContain('batch=all')
    expect(screen.getByLabelText('Batch status')).toHaveValue('all')
    await user.selectOptions(screen.getByLabelText('Certificate eligibility'), '')
    expect(push.mock.calls[1][0]).not.toContain('batch=')
    expect(screen.getByLabelText('Batch status')).toHaveValue('running')
  })

  it('keeps a batch chosen on the eligible list in the link', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} selectedCertificate="eligible" selectedBatch="all" />)
    await user.selectOptions(screen.getByLabelText('Batch status'), 'running')
    expect(push.mock.calls[0][0]).toContain('batch=running')
  })

  it('switches staff between their students and everyone, and remembers it', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} role="staff" courseSwitch={{ view: 'mine', asked: null, hasCourses: true }} />)
    expect(screen.getByRole('button', { name: 'My students' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'All students' }))
    expect(push.mock.calls[0][0]).toContain('courses=all')
    expect(document.cookie).toContain('course-view=all')
    document.cookie = 'course-view=; max-age=0; path=/'
  })

  it('searches everyone, whichever students are showing', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} role="staff" courseSwitch={{ view: 'mine', asked: 'mine', hasCourses: true }} />)
    await user.type(screen.getByLabelText('Search name, phone, or register ID'), 'asha{Enter}')
    expect(replace.mock.calls[0][0]).toContain('search=asha')
    expect(replace.mock.calls[0][0]).not.toContain('courses=')
  })

  it('searches as you type, without Enter', async () => {
    const user = userEvent.setup()
    render(<StudentsView {...base} />)
    await user.type(screen.getByLabelText('Search name, phone, or register ID'), 'a')
    await vi.waitFor(() => expect(replace).toHaveBeenCalledOnce())
    expect(replace.mock.calls[0]).toEqual([expect.stringContaining('search=a'), { scroll: false }])
    expect(replace.mock.calls[0][0]).toContain('batch=all')
  })

  it('asks staff with no courses to pin some, and shows no switch to managers', () => {
    const { unmount } = render(
      <StudentsView {...base} role="staff" courseSwitch={{ view: 'all', asked: null, hasCourses: false }} />,
    )
    expect(screen.getByRole('link', { name: 'Attendance' })).toHaveAttribute('href', '/attendance')
    expect(screen.queryByRole('button', { name: 'My students' })).not.toBeInTheDocument()
    unmount()
    render(<StudentsView {...base} />)
    expect(screen.queryByRole('group', { name: 'Which courses to show' })).not.toBeInTheDocument()
  })
})
