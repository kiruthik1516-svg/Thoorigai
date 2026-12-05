// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { NeedsAttentionPanel } from '@/modules/dashboard/components/NeedsAttentionPanel'
import type { AttentionStudent } from '@/modules/dashboard/attention'

afterEach(cleanup)

const students = (n: number, balance?: number): AttentionStudent[] =>
  Array.from({ length: n }, (_, i) => ({
    registerId: 1001 + i,
    name: `Student ${1001 + i}`,
    course: 'Full Stack',
    ...(balance === undefined ? {} : { balance }),
  }))

describe('NeedsAttentionPanel', () => {
  it('shows nothing when there is nothing to do', () => {
    const { container } = render(<NeedsAttentionPanel items={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('links each student waiting for a certificate to their page, five at a time', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'certificates', count: 7, students: students(7) }]} />)
    expect(screen.getByRole('heading', { name: '7 students have paid in full but no certificate' })).toBeInTheDocument()
    const first = screen.getByRole('list', { name: 'Students waiting for a certificate' })
    expect(within(first).getAllByRole('link')).toHaveLength(5)
    expect(within(first).getByRole('link', { name: /Student 1001/ })).toHaveAttribute('href', '/students/1001')
    expect(screen.getByText('Show 2 more')).toBeInTheDocument()
  })

  it('says how much is still to collect and shows each balance', () => {
    render(
      <NeedsAttentionPanel items={[{ kind: 'fees', count: 2, totalBalance: 45000, students: students(2, 22500) }]} />,
    )
    expect(screen.getByRole('heading', { name: /still to collect from 2 students/ })).toHaveTextContent('45,000')
    expect(screen.queryByText(/Show \d+ more/)).not.toBeInTheDocument()
  })

  it('says when attendance was last marked, in India time', () => {
    render(
      <NeedsAttentionPanel items={[{ kind: 'attendance', lastMarkedDate: '2026-11-28', daysSinceLastMarked: 6 }]} />,
    )
    expect(screen.getByText('Last marked on Sat, 28 Nov, 2026 (6 days ago).')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mark attendance/ })).toHaveAttribute('href', '/attendance')
  })

  it('names who has not posted a daily update and links to that day for the team', () => {
    render(
      <NeedsAttentionPanel
        items={[{ kind: 'updates', date: '2026-12-05', missing: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], unseen: 1 }]}
      />,
    )
    expect(screen.getByText('7 people have not posted a daily update for Sat, 5 Dec, 2026')).toBeInTheDocument()
    expect(screen.getByText('1 posted update is waiting for you to read.')).toBeInTheDocument()
    expect(screen.getByText('A, B, C, D, E and 2 more')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open the team/ })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&date=2026-12-05',
    )
  })

  it('counts unread updates when everyone has posted', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'updates', date: '2026-12-05', missing: [], unseen: 3 }]} />)
    expect(screen.getByText('3 daily updates are waiting for you to read')).toBeInTheDocument()
    expect(screen.getByText('Posted for Sat, 5 Dec, 2026.')).toBeInTheDocument()
  })
})
