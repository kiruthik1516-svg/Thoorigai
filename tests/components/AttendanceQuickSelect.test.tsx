// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { AttendanceClientView } from '@/modules/attendance/components/AttendanceClientView'

vi.mock('@/lib/brand', () => ({ brand: { legalName: 'Test Academy LLP', displayName: 'Test Academy' } }))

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

function view(
  props: {
    assigned?: string[]
    pinned?: string[]
    scope?: 'mine' | 'all' | null
    date?: string
    progress?: Record<
      string,
      { courseId: string; enrolled: number; marked: number; present: number; absent: number; exempt: number }
    >
  } = {},
) {
  return render(
    <AttendanceClientView
      courses={courses}
      categories={[]}
      selectedDate={props.date ?? '2026-12-08'}
      roster={[]}
      courseReports={[]}
      studentReports={[]}
      courseCategoryMap={{}}
      assignedCourseIds={props.assigned}
      pinnedCourseIds={props.pinned}
      recordsSection={<p>records go here</p>}
      recordsScope={props.scope ?? null}
      progress={props.progress}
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
    expect(screen.getByText(/^Pinned/)).toBeInTheDocument()
    expect(screen.getByText(/^Assigned · 6 Months/)).toBeInTheDocument()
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

describe('attendance records', () => {
  it('are not part of the daily marking view', () => {
    view({ assigned: ['c1'] })
    expect(screen.queryByText('records go here')).not.toBeInTheDocument()
  })
})

describe('your classes for the day', () => {
  const day = (marked: number, enrolled = 4) => ({
    courseId: 'c1',
    enrolled,
    marked,
    present: marked,
    absent: 0,
    exempt: 0,
  })

  it('shows how far each class is and what is left', () => {
    view({ assigned: ['c1', 'c2'], progress: { c1: day(3), c2: { ...day(0), courseId: 'c2' } } })
    expect(screen.getByText('3 of 4 marked · 3 present · 0 absent')).toBeInTheDocument()
    expect(screen.getByText('In progress')).toBeInTheDocument()
    expect(screen.getByText('Not started')).toBeInTheDocument()
    expect(screen.getByText(/0 of 2 marked for/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Continue/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Mark/ })).toBeInTheDocument()
  })

  it('says when everything is done', () => {
    view({ assigned: ['c1'], progress: { c1: day(4) } })
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(screen.getByText(/All 1 marked for/)).toBeInTheDocument()
  })
})

describe('session date', () => {
  it('cannot step into the future, and refuses a day that has not happened', () => {
    view({ date: '2099-01-05' })
    expect(screen.getByRole('alert')).toHaveTextContent(/has not happened yet/)
    expect(screen.getByRole('button', { name: /Load roster/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled()
  })

  it('mentions a Sunday', () => {
    view({ date: '2026-12-06' })
    expect(screen.getByText(/This is a Sunday/)).toBeInTheDocument()
  })
})
