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

  it('starts closed: a chip per item, so the dashboard stays the focus', () => {
    const { container } = render(
      <NeedsAttentionPanel
        items={[
          { kind: 'certificates', count: 31, students: students(31) },
          { kind: 'fees', count: 14, totalBalance: 153699, students: students(14, 1000) },
          { kind: 'attendance', lastMarkedDate: null, daysSinceLastMarked: null },
          { kind: 'updates', date: '2026-12-05', missing: ['A', 'B'], unseen: 0 },
        ]}
      />,
    )
    expect(container.querySelector('details')).not.toHaveAttribute('open')
    expect(screen.getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument()
    expect(screen.getByText('31 to certify')).toBeInTheDocument()
    expect(screen.getByText(/1,53,699 due/)).toBeInTheDocument()
    expect(screen.getByText('No attendance today')).toBeInTheDocument()
    expect(screen.getByText('2 updates missing')).toBeInTheDocument()
  })

  it('puts your own update and today’s attendance in one card, so five items make four cards', () => {
    const { container } = render(
      <NeedsAttentionPanel
        items={[
          { kind: 'myUpdate', prompt: { kind: 'yesterday', date: '2026-12-07' } },
          { kind: 'certificates', count: 3, students: students(3) },
          { kind: 'fees', count: 2, totalBalance: 45000, students: students(2, 22500) },
          { kind: 'attendance', lastMarkedDate: '2026-11-28', daysSinceLastMarked: 10 },
          { kind: 'updates', date: '2026-12-07', missing: ['A', 'B'], unseen: 0 },
        ]}
      />,
    )
    const grid = container.querySelector('details > div') as HTMLElement
    expect(grid.children).toHaveLength(4)
    const today = grid.children[0] as HTMLElement
    expect(within(today).getByText('Your update')).toBeInTheDocument()
    expect(within(today).getByText('Not marked')).toBeInTheDocument()
    expect(within(today).getByRole('link', { name: /Post it now/ })).toHaveAttribute('href', '/daily-updates')
    expect(within(today).getByRole('link', { name: /Mark attendance/ })).toHaveAttribute('href', '/attendance')
    // The chips above still list every item.
    expect(screen.getByText('No attendance today')).toBeInTheDocument()
    expect(screen.getByText('Your update is missing')).toBeInTheDocument()
  })

  it('keeps a lone attendance item as its own card', () => {
    const { container } = render(
      <NeedsAttentionPanel items={[{ kind: 'attendance', lastMarkedDate: null, daysSinceLastMarked: null }]} />,
    )
    expect((container.querySelector('details > div') as HTMLElement).children).toHaveLength(1)
    expect(screen.getByText('Not marked')).toBeInTheDocument()
  })

  it('links each student waiting for a certificate to their page, all in one scrolling list', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'certificates', count: 7, students: students(7) }]} />)
    expect(
      screen.getByRole('heading', { name: 'finished students have paid in full but no certificate' }),
    ).toBeInTheDocument()
    expect(screen.getByText('7', { selector: 'p' })).toBeInTheDocument()
    const first = screen.getByRole('list', { name: 'Students waiting for a certificate' })
    expect(within(first).getAllByRole('link')).toHaveLength(7)
    expect(first).toHaveClass('overflow-y-auto')
    expect(within(first).getByRole('link', { name: /Student 1001/ })).toHaveAttribute('href', '/students/1001')
    expect(screen.queryByText(/Show \d+ more/)).not.toBeInTheDocument()
  })

  it('says how much is still to collect and shows each balance', () => {
    render(
      <NeedsAttentionPanel items={[{ kind: 'fees', count: 2, totalBalance: 45000, students: students(2, 22500) }]} />,
    )
    expect(screen.getByRole('heading', { name: /still to collect from 2 students/ })).toBeInTheDocument()
    expect(screen.getByText(/45,000/, { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByText(/Show \d+ more/)).not.toBeInTheDocument()
  })

  it('says when attendance was last marked, in India time', () => {
    render(
      <NeedsAttentionPanel items={[{ kind: 'attendance', lastMarkedDate: '2026-11-28', daysSinceLastMarked: 6 }]} />,
    )
    expect(screen.getByText('Last marked on Sat, 28 Nov 2026 (6 days ago).')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mark attendance/ })).toHaveAttribute('href', '/attendance')
  })

  it('names who has not posted a daily update and links to that day for the team', () => {
    render(
      <NeedsAttentionPanel
        items={[{ kind: 'updates', date: '2026-12-05', missing: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], unseen: 1 }]}
      />,
    )
    expect(screen.getByText('people have not posted a daily update for Sat, 5 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('1 posted update is waiting for you to read.')).toBeInTheDocument()
    expect(screen.getByText('A, B, C, D, E, F, G')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open the team/ })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&date=2026-12-05',
    )
  })

  it('folds the person’s own missing update into the panel, with a link to post it', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'myUpdate', prompt: { kind: 'yesterday', date: '2026-12-07' } }]} />)
    expect(screen.getByText('Your update is missing')).toBeInTheDocument()
    expect(screen.getByText('not posted for Mon, 7 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('You can still post it today. After that the day is locked.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post it now/ })).toHaveAttribute('href', '/daily-updates')
  })

  it('asks for today’s update when it is the same day', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'myUpdate', prompt: { kind: 'today', date: '2026-12-08' } }]} />)
    expect(screen.getAllByText('Post today’s update').length).toBeGreaterThan(0)
    expect(screen.getByText('is due before you finish today')).toBeInTheDocument()
  })

  it('counts unread updates when everyone has posted', () => {
    render(<NeedsAttentionPanel items={[{ kind: 'updates', date: '2026-12-05', missing: [], unseen: 3 }]} />)
    expect(screen.getByText('daily updates are waiting for you to read')).toBeInTheDocument()
    expect(screen.getByText('Posted for Sat, 5 Dec 2026.')).toBeInTheDocument()
  })
})
