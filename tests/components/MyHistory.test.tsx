// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { MyHistory } from '@/modules/daily-updates/components/MyHistory'
import { parseActivity } from '@/modules/daily-updates/draft'
import type { DailyUpdate } from '@/modules/daily-updates/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
afterEach(cleanup)

/** `count` updates, newest first, one for each day going back from 28 Dec 2026. */
function updates(count: number): DailyUpdate[] {
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.UTC(2026, 11, 28 - i))
    return {
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      userId: 'user-1',
      workDate: day.toISOString().slice(0, 10),
      status: 'posted' as const,
      done: `Work number ${i + 1}`,
      nextPlan: '',
      blockers: '',
      activity: parseActivity({}),
      acknowledgedByName: null,
      acknowledgedAt: null,
      createdAt: day.toISOString(),
      updatedAt: day.toISOString(),
      replies: [],
    }
  })
}

const cards = () => within(screen.getByRole('list', { name: 'Your history' })).getAllByRole('article')

describe('MyHistory', () => {
  it('shows the latest few first, with how many there are in all', () => {
    render(<MyHistory updates={updates(25)} />)
    expect(cards()).toHaveLength(6)
    expect(screen.getByText('Work number 1')).toBeInTheDocument()
    expect(screen.queryByText('Work number 7')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Your history/ })).toHaveTextContent('25 updates')
    expect(screen.getByRole('button', { name: 'Show earlier updates (19 more)' })).toBeInTheDocument()
  })

  it('adds ten more each time “Show earlier” is pressed, and stops offering it at the end', async () => {
    const user = userEvent.setup()
    render(<MyHistory updates={updates(25)} />)
    await user.click(screen.getByRole('button', { name: /Show earlier updates/ }))
    expect(cards()).toHaveLength(16)
    expect(screen.getByRole('button', { name: 'Show earlier updates (9 more)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Show earlier updates/ }))
    expect(cards()).toHaveLength(25)
    expect(screen.getByText('Work number 25')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show earlier updates/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/latest \d+ updates/)).not.toBeInTheDocument()
  })

  it('needs no button when everything fits', () => {
    render(<MyHistory updates={updates(3)} />)
    expect(cards()).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /Show earlier updates/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Your history/ })).toHaveTextContent('3 updates')
  })

  it('says so when the page could not load any more, once all of what it did load is showing', async () => {
    const user = userEvent.setup()
    render(<MyHistory updates={updates(8)} limit={8} />)
    expect(screen.queryByText('These are your latest 8 updates.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show earlier updates (2 more)' }))
    expect(cards()).toHaveLength(8)
    expect(screen.getByText('These are your latest 8 updates.')).toBeInTheDocument()
  })

  it('says nothing about a limit when fewer than the limit were loaded', () => {
    render(<MyHistory updates={updates(5)} limit={8} />)
    expect(screen.queryByText(/latest \d+ updates/)).not.toBeInTheDocument()
  })

  it('keeps the empty state', () => {
    render(<MyHistory updates={[]} />)
    expect(screen.getByText('Your posted updates, and any replies, will appear here.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your history' })).not.toBeInTheDocument()
  })
})
