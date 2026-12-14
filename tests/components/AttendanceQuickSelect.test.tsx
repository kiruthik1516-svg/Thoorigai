// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { AttendanceClientView } from '@/modules/attendance/components/AttendanceClientView'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh }),
  useSearchParams: () => new URLSearchParams(),
}))

const courses = [
  { id: 'c1', name: 'Full Stack Development', categoryId: 'k1', categoryName: 'Elite', duration: '6 Months' },
  { id: 'c2', name: 'Data Science & AI', categoryId: 'k1', categoryName: 'Elite', duration: '6 Months' },
  { id: 'c3', name: 'Summer Camp', categoryId: 'k2', categoryName: 'Essential', duration: null },
]

function view(props: { assigned?: string[]; pinned?: string[]; scope?: 'mine' | 'all' | null; course?: string } = {}) {
  return render(
    <AttendanceClientView
      courses={courses}
      categories={[]}
      selectedDate="2026-12-08"
      selectedCourseId={props.course}
      roster={[]}
      courseReports={[]}
      studentReports={[]}
      courseCategoryMap={{}}
      assignedCourseIds={props.assigned}
      pinnedCourseIds={props.pinned}
      recordsSection={<p>records go here</p>}
      recordsScope={props.scope ?? null}
    />,
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ data: {} }), { status: 200 })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  refresh.mockClear()
})

describe('attendance quick select', () => {
  it('lists only assigned and pinned courses, pinned first', () => {
    view({ assigned: ['c1'], pinned: ['c3'] })
    const cards = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(cards).toEqual(['Summer Camp', 'Full Stack Development'])
    expect(screen.queryByText('Data Science & AI', { selector: 'h4' })).not.toBeInTheDocument()
    expect(screen.getByText('Pinned')).toBeInTheDocument()
    expect(screen.getByText('Assigned · 6 Months')).toBeInTheDocument()
  })

  it('says so when there is nothing assigned or pinned', () => {
    view()
    expect(screen.getByText(/no assigned or pinned courses yet/i)).toBeInTheDocument()
    expect(screen.queryAllByRole('heading', { level: 4 })).toHaveLength(0)
  })

  it('pins a course for the signed-in person', async () => {
    view({ assigned: ['c1'] })
    await userEvent.click(screen.getByRole('button', { name: 'Pin Full Stack Development' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith(
      '/api/attendance/pins',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ courseId: 'c1' }) }),
    )
  })

  it('unpins a pinned course', async () => {
    view({ pinned: ['c2'] })
    await userEvent.click(screen.getByRole('button', { name: 'Unpin Data Science & AI' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith(
      '/api/attendance/pins?courseId=c2',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('shows the error when pinning fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: 'You can pin up to 12 courses.' } }), { status: 400 }),
      ),
    )
    view({ assigned: ['c1'] })
    await userEvent.click(screen.getByRole('button', { name: 'Pin Full Stack Development' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You can pin up to 12 courses.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('pinning the open course', () => {
  it('has a pin button beside the course picker, named for the picked course', async () => {
    view({ course: 'c2' })
    await userEvent.click(screen.getByRole('button', { name: 'Pin Data Science & AI to quick access' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith(
      '/api/attendance/pins',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ courseId: 'c2' }) }),
    )
  })

  it('lists the pinned course under quick access, ready to remove', () => {
    view({ course: 'c2', pinned: ['c2'] })
    const quick = screen.getByRole('navigation', { name: 'Quick access courses' })
    expect(within(quick).getByRole('button', { name: 'Data Science & AI' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Unpin Data Science & AI from quick access' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('cannot be pressed before a course is picked', () => {
    view()
    expect(screen.getByRole('button', { name: 'Choose a course to pin it' })).toBeDisabled()
  })
})

describe('attendance records', () => {
  it('are not part of the daily marking view', () => {
    view({ assigned: ['c1'] })
    expect(screen.queryByText('records go here')).not.toBeInTheDocument()
  })
})
