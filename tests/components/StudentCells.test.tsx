// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { BatchStartCell, CourseCell } from '@/modules/students/components/StudentCells'

afterEach(cleanup)

const durations = new Map<string, string | undefined>([['professional course', '6 Months']])

describe('CourseCell', () => {
  it('shows the full course name and the plan, without a category tag', () => {
    render(
      <CourseCell
        student={{ course: 'Professional Course', batch: 'Full Stack - Python' }}
        durationByCourse={durations}
      />,
    )
    expect(screen.getByText('Full Stack - Python')).toBeInTheDocument()
    expect(screen.getByText('Professional Course · 6 Months')).toBeInTheDocument()
    expect(screen.queryByText('Elite')).not.toBeInTheDocument()
  })
})

describe('BatchStartCell', () => {
  it('shows the start date, the month the batch is in and when it ends', () => {
    render(
      <BatchStartCell
        student={{ course: 'Professional Course', batchStartDate: '2026-07-01' }}
        durationByCourse={durations}
        today="2026-12-08"
      />,
    )
    expect(screen.getByText('1 Jul 2026')).toBeInTheDocument()
    expect(screen.getByText(/Month 6 of 6 · ends 1 Jan 2027/)).toBeInTheDocument()
  })

  it('says a finished batch has ended', () => {
    render(
      <BatchStartCell
        student={{ course: 'Professional Course', batchStartDate: '2026-01-05' }}
        durationByCourse={durations}
        today="2026-12-08"
      />,
    )
    expect(screen.getByText(/Ended \d+ days ago/)).toBeInTheDocument()
  })

  it('shows a dash when no start date is recorded', () => {
    render(<BatchStartCell student={{ course: 'x' }} durationByCourse={durations} today="2026-12-08" />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })
})
