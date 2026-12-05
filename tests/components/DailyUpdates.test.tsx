// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { MyDayEditor } from '@/modules/daily-updates/components/MyDayEditor'
import { UpdateCard } from '@/modules/daily-updates/components/UpdateCard'
import { TeamDayView } from '@/modules/daily-updates/components/TeamDayView'
import { TeamWeekView } from '@/modules/daily-updates/components/TeamWeekView'
import { DailyUpdatePrompt } from '@/modules/daily-updates/components/DailyUpdatePrompt'
import { parseActivity } from '@/modules/daily-updates/draft'
import type { DailyUpdate, TeamMemberDay, TeamMemberWeek } from '@/modules/daily-updates/types'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }))

const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ data: {} })))
beforeEach(() => {
  fetchMock.mockClear()
  refresh.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sentBody = (call = 0) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body))

function update(overrides: Partial<DailyUpdate> = {}): DailyUpdate {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    userId: 'user-1',
    workDate: '2026-12-04',
    status: 'posted',
    done: 'Took the morning batch',
    nextPlan: '',
    blockers: '',
    activity: parseActivity({}),
    acknowledgedByName: null,
    acknowledgedAt: null,
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
    replies: [],
    ...overrides,
  }
}

const day = (date: string, label: string, saved: DailyUpdate | null = null, activity = {}) => ({
  date,
  label,
  update: saved,
  activity: parseActivity(activity),
})

describe('MyDayEditor', () => {
  it('starts a new update from the day’s app activity and posts it', async () => {
    const user = userEvent.setup()
    render(
      <MyDayEditor
        today={day('2026-12-04', 'Today', null, { attendanceMarks: 3, attendanceStudents: 3, studentsAdded: 1 })}
        yesterday={day('2026-12-03', 'Yesterday')}
      />,
    )
    const done = screen.getByLabelText(/What I did/)
    expect(done).toHaveValue('- Marked attendance for 3 students\n- Added 1 new student\n- ')
    await user.type(done, 'Called two parents')
    await user.type(screen.getByLabelText('Blockers / help needed'), 'Projector broken')
    await user.click(screen.getByRole('button', { name: 'Post update' }))

    expect(fetchMock.mock.calls[0][0]).toBe('/api/daily-updates')
    expect(sentBody()).toMatchObject({
      workDate: '2026-12-04',
      status: 'posted',
      done: '- Marked attendance for 3 students\n- Added 1 new student\n- Called two parents',
      blockers: 'Projector broken',
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Update saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('keeps the words of a saved update, and switches to yesterday', async () => {
    const user = userEvent.setup()
    render(
      <MyDayEditor
        today={day('2026-12-04', 'Today', update({ done: 'My own words' }), { studentsAdded: 5 })}
        yesterday={day('2026-12-03', 'Yesterday', null, { paymentsRecorded: 2 })}
      />,
    )
    expect(screen.getByLabelText(/What I did/)).toHaveValue('My own words')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Yesterday' }))
    expect(screen.getByLabelText(/What I did/)).toHaveValue('- Recorded 2 payments\n- ')
    await user.click(screen.getByRole('button', { name: /On leave that day/ }))
    expect(sentBody()).toMatchObject({ workDate: '2026-12-03', status: 'leave' })
  })

  it('shows a leave day as a short card, and reopens the form to write an update', async () => {
    const user = userEvent.setup()
    render(
      <MyDayEditor
        today={day('2026-12-04', 'Today', update({ status: 'leave', done: '' }))}
        yesterday={day('2026-12-03', 'Yesterday')}
      />,
    )
    expect(screen.getByText('You are on leave today')).toBeInTheDocument()
    expect(screen.queryByLabelText(/What I did/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Today, posted' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: /Cancel leave/ }))
    await user.type(screen.getByLabelText(/What I did/), 'Came in after all')
    await user.click(screen.getByRole('button', { name: 'Post update' }))
    expect(sentBody()).toMatchObject({ workDate: '2026-12-04', status: 'posted', done: 'Came in after all' })
    expect(await screen.findByRole('status')).toHaveTextContent('Update saved.')
  })

  it('shows the reason when the server refuses', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'That day is locked.' } }), { status: 400 }),
    )
    const user = userEvent.setup()
    render(<MyDayEditor today={day('2026-12-04', 'Today', update())} yesterday={day('2026-12-03', 'Yesterday')} />)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That day is locked.')
  })
})

describe('UpdateCard', () => {
  it('lets a manager mark someone’s update as seen', async () => {
    const user = userEvent.setup()
    render(<UpdateCard update={update({ blockers: 'Need a projector' })} canAcknowledge />)
    expect(screen.getByText('Need a projector')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Mark as seen/ }))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/daily-updates/acknowledge')
    expect(sentBody()).toEqual({ updateId: '11111111-1111-4111-8111-111111111111' })
    expect(refresh).toHaveBeenCalled()
  })

  it('shows who has seen it and the replies, and sends a reply', async () => {
    const user = userEvent.setup()
    render(
      <UpdateCard
        update={update({
          acknowledgedByName: 'Priya',
          acknowledgedAt: '2026-12-04T12:00:00Z',
          replies: [
            { id: 'r1', authorId: 'm1', authorName: 'Priya', body: 'Good work', createdAt: '2026-12-04T12:00:00Z' },
          ],
        })}
        canAcknowledge
      />,
    )
    expect(screen.getByText('Seen by Priya')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark as seen/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Replies' })).getByText('Good work')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.type(screen.getByLabelText('Reply'), 'Thank you')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/daily-updates/replies')
    expect(sentBody()).toMatchObject({ body: 'Thank you' })
  })

  it('shows a leave day without the work sections', () => {
    render(<UpdateCard update={update({ status: 'leave', done: '' })} />)
    expect(screen.getByText('On leave')).toBeInTheDocument()
    expect(screen.queryByText('What I did')).not.toBeInTheDocument()
  })
})

describe('TeamDayView', () => {
  const member = (name: string, saved: DailyUpdate | null, userId = name): TeamMemberDay => ({
    userId,
    name,
    role: 'staff',
    update: saved,
  })

  it('puts blockers first and lists who has not posted', async () => {
    const user = userEvent.setup()
    render(
      <TeamDayView
        date="2026-12-03"
        today="2026-12-04"
        currentUserId="me"
        members={[
          member('Anu', null),
          member('Bala', update({ id: 'b', acknowledgedAt: '2026-12-03T12:00:00Z', acknowledgedByName: 'Priya' })),
          member('Chitra', update({ id: 'c', blockers: 'Lab is locked' })),
          member('Devi', update({ id: 'd', status: 'leave', done: '' })),
        ]}
      />,
    )
    expect(screen.getByText(/2 posted · 1 on leave · 1 not posted · 1 with blockers/)).toBeInTheDocument()
    const names = within(screen.getByRole('list', { name: 'Team updates' }))
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent?.replace('Staff', '').trim())
    expect(names).toEqual(['Chitra', 'Bala', 'Devi'])
    // Who has not posted sits in a short strip, closed while there are updates to read.
    const waiting = screen.getByRole('button', { name: /Waiting on 1 member/ })
    expect(waiting).toHaveAttribute('aria-expanded', 'false')
    await user.click(waiting)
    expect(within(screen.getByRole('list', { name: 'Not posted' })).getByText('Anu')).toBeInTheDocument()
    // Looking at a past day: a way back to today and to the next day.
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&date=2026-12-04',
    )
    expect(screen.getByRole('link', { name: 'Next day' })).toBeInTheDocument()
  })

  it('filters the day by posted, on leave and not posted', async () => {
    const user = userEvent.setup()
    render(
      <TeamDayView
        date="2026-12-04"
        today="2026-12-04"
        currentUserId="me"
        members={[
          member('Anu', null),
          member('Bala', update({ id: 'b' })),
          member('Devi', update({ id: 'd', status: 'leave', done: '' })),
        ]}
      />,
    )
    const cardNames = () =>
      within(screen.getByRole('list', { name: 'Team updates' }))
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent?.replace('Staff', '').trim())

    await user.click(screen.getByRole('button', { name: 'Posted (1)' }))
    expect(cardNames()).toEqual(['Bala'])
    expect(screen.queryByRole('button', { name: /Waiting on/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'On leave (1)' }))
    expect(cardNames()).toEqual(['Devi'])

    await user.click(screen.getByRole('button', { name: 'Not posted (1)' }))
    expect(screen.queryByRole('list', { name: 'Team updates' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Not posted' })).getByText('Anu')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'All (3)' }))
    expect(screen.getByRole('button', { name: 'All (3)' })).toHaveAttribute('aria-pressed', 'true')
    expect(cardNames()).toEqual(['Bala', 'Devi'])
  })

  it('opens the waiting strip when nobody has posted yet', () => {
    render(<TeamDayView date="2026-12-04" today="2026-12-04" currentUserId="me" members={[member('Anu', null)]} />)
    expect(screen.getByRole('button', { name: /Waiting on 1 member/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('No updates posted for this day yet.')).toBeInTheDocument()
  })

  it('does not offer to mark your own update as seen', () => {
    render(
      <TeamDayView date="2026-12-04" today="2026-12-04" currentUserId="me" members={[member('Me', update(), 'me')]} />,
    )
    expect(screen.queryByRole('button', { name: /Mark as seen/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Next day' })).not.toBeInTheDocument()
  })
})

describe('TeamWeekView', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']
  const members: TeamMemberWeek[] = [
    {
      userId: 'user-1',
      name: 'Asha',
      role: 'staff',
      updates: {
        '2026-12-07': update({ workDate: '2026-12-07' }),
        '2026-12-08': update({ workDate: '2026-12-08', blockers: 'Projector broken' }),
      },
    },
    {
      userId: 'user-2',
      name: 'Ravi',
      role: 'moderator',
      updates: { '2026-12-07': update({ userId: 'user-2', status: 'leave', done: '' }) },
    },
  ]

  it('shows each person’s week, Monday to Saturday, and links each day', () => {
    render(<TeamWeekView days={days} today="2026-12-09" members={members} />)
    expect(screen.getByRole('heading', { name: 'Week of Mon, 7 Dec, 2026' })).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Person',
      'Mon 72 of 2',
      'Tue 81 of 2',
      'Wed 90 of 2',
      'Thu 10—',
      'Fri 11—',
      'Sat 12—',
    ])
    expect(screen.getByRole('link', { name: 'Asha, Mon 7: Posted' })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&date=2026-12-07',
    )
    expect(screen.getByRole('link', { name: 'Asha, Tue 8: Posted, with a blocker' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ravi, Mon 7: On leave' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ravi, Tue 8: Not posted' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Asha, Wed 9: Not posted yet' })).toBeInTheDocument()
    // Days still to come are not links.
    expect(screen.queryByRole('link', { name: /^Asha, Thu 10/ })).not.toBeInTheDocument()
    expect(screen.getByText('Asha, Thu 10: Still to come')).toBeInTheDocument()
  })

  it('moves between weeks, but not into the future', () => {
    render(<TeamWeekView days={days} today="2026-12-09" members={members} />)
    expect(screen.getByRole('link', { name: 'Previous week' })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&mode=week&date=2026-11-30',
    )
    expect(screen.queryByRole('link', { name: 'Next week' })).not.toBeInTheDocument()
    cleanup()
    render(<TeamWeekView days={days} today="2026-12-16" members={members} />)
    expect(screen.getByRole('link', { name: 'Next week' })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&mode=week&date=2026-12-14',
    )
    expect(screen.getByRole('link', { name: 'This week' })).toBeInTheDocument()
  })
})

describe('DailyUpdatePrompt', () => {
  it('asks for a missing update from yesterday, while it can still be posted', () => {
    render(<DailyUpdatePrompt prompt={{ kind: 'yesterday', date: '2026-12-05' }} />)
    expect(
      screen.getByRole('heading', { name: 'You have not posted your daily update for Sat, 5 Dec, 2026' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post it now/ })).toHaveAttribute('href', '/daily-updates')
  })

  it('asks for today’s update, or shows nothing', () => {
    const { container } = render(<DailyUpdatePrompt prompt={null} />)
    expect(container).toBeEmptyDOMElement()
    render(<DailyUpdatePrompt prompt={{ kind: 'today', date: '2026-12-07' }} />)
    expect(screen.getByRole('link', { name: /Post today’s update/ })).toBeInTheDocument()
  })
})
