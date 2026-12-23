// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

const nav = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => nav }))

import { CalendarView } from '@/modules/calendar/components/CalendarView'
import { lanesThatFit } from '@/modules/calendar/components/MonthGrid'
import type { CalendarData, CalendarEvent } from '@/modules/calendar/types'

const event = (over: Partial<CalendarEvent> & { id: string }): CalendarEvent => ({
  kind: 'holiday',
  title: over.id,
  startDate: '2027-01-26',
  endDate: '2027-01-26',
  halfDay: false,
  closesClasses: true,
  userId: null,
  personName: null,
  note: '',
  ...over,
})

const data: CalendarData = {
  weeklyOff: [{ weekday: 7, weeks: null }],
  events: [
    event({ id: 'rd', title: 'Republic Day' }),
    event({
      id: 'half',
      kind: 'closed',
      title: 'Closes at 1 pm',
      halfDay: true,
      closesClasses: false,
      startDate: '2027-01-27',
      endDate: '2027-01-27',
    }),
    event({
      id: 'l1',
      kind: 'leave',
      title: 'On leave',
      userId: 'u1',
      personName: 'Priya Raman',
      startDate: '2027-01-12',
      endDate: '2027-01-14',
      note: 'wedding',
    }),
  ],
  leave: [{ userId: 'u2', personName: 'Karthik S', date: '2027-01-20' }],
  batches: [{ kind: 'start', date: '2027-01-04', course: 'Python', batch: null, students: 8 }],
}

const people = [{ userId: 'u1', name: 'Priya Raman' }]

function setup(over: Partial<React.ComponentProps<typeof CalendarView>> = {}) {
  return render(
    <CalendarView
      data={data}
      year={2027}
      today="2027-01-10"
      initialDate="2027-01-13"
      initialView="month"
      canEdit
      isManager
      people={people}
      {...over}
    />,
  )
}

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

const day = (iso: string) => document.querySelector<HTMLElement>(`[data-date="${iso}"]`)!

describe('fitting the month on one screen', () => {
  it('shows as many rows of bars as the height of a day allows, between one and four', () => {
    expect(lanesThatFit(138)).toBe(3) // a day on a 1080p screen
    expect(lanesThatFit(158)).toBe(4)
    expect(lanesThatFit(157)).toBe(3)
    expect(lanesThatFit(100)).toBe(1)
    expect(lanesThatFit(40)).toBe(1) // never none: the day still shows something
    expect(lanesThatFit(600)).toBe(4)
  })

  it('points the grid at the keyboard help, which is in the page even when there is no room to show it', () => {
    setup()
    const help = document.getElementById('calendar-keys')
    expect(help).not.toBeNull()
    expect(screen.getByRole('grid')).toHaveAttribute('aria-describedby', 'calendar-keys')
    expect(help).toHaveTextContent('arrow keys move by day or week')
  })
})

describe('the month grid', () => {
  it('has one tab stop, on the selected day, and names each day with what is on it', () => {
    setup()
    const stops = [...document.querySelectorAll('[data-date]')].filter((el) => el.getAttribute('tabindex') === '0')
    expect(stops).toHaveLength(1)
    expect(stops[0]).toBe(day('2027-01-13'))
    expect(day('2027-01-26')).toHaveAccessibleName(/Tuesday, 26 January.*Republic Day/)
    expect(day('2027-01-10')).toHaveAccessibleName(/Sunday, 10 January, today, weekly off/)
    expect(day('2027-01-10')).toHaveAttribute('aria-current', 'date')
    expect(day('2027-01-13')).toHaveAccessibleName(/Priya Raman on leave/)
  })

  it('names the month in a polite live heading so a change is announced', () => {
    setup()
    const heading = screen.getByRole('heading', { level: 2, name: 'January 2027' })
    expect(heading).toHaveAttribute('aria-live', 'polite')
    expect(screen.getAllByRole('columnheader').map((h) => h.getAttribute('aria-label'))).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])
  })

  it('moves by a day or a week with the arrow keys and by the week with Home and End', async () => {
    const user = userEvent.setup()
    setup()
    day('2027-01-13').focus()
    await user.keyboard('{ArrowRight}')
    expect(day('2027-01-14')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(day('2027-01-21')).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowUp}')
    expect(day('2027-01-13')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(day('2027-01-11')).toHaveFocus()
    await user.keyboard('{End}')
    expect(day('2027-01-17')).toHaveFocus()
  })

  it('changes month with Page Up and Page Down, and the heading follows', async () => {
    const user = userEvent.setup()
    setup()
    day('2027-01-13').focus()
    await user.keyboard('{PageDown}')
    expect(screen.getByRole('heading', { level: 2, name: 'February 2027' })).toBeInTheDocument()
    expect(day('2027-02-13')).toHaveFocus()
    await user.keyboard('{PageUp}')
    expect(screen.getByRole('heading', { level: 2, name: 'January 2027' })).toBeInTheDocument()
    expect(nav.push).not.toHaveBeenCalled()
    // Back past New Year is another year of data: the server is asked for it instead of showing an empty month.
    await user.keyboard('{PageUp}')
    expect(nav.push).toHaveBeenCalledWith('/calendar?date=2026-12-13&view=month', { scroll: false })
  })

  it('loads the next year from the server when the keyboard crosses New Year', async () => {
    const user = userEvent.setup()
    setup({ initialDate: '2027-12-31' })
    day('2027-12-31').focus()
    await user.keyboard('{ArrowRight}')
    expect(nav.push).toHaveBeenCalledWith('/calendar?date=2028-01-01&view=month', { scroll: false })
  })

  it('shows the details of a tapped day in the panel', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(day('2027-01-26'))
    const panel = screen.getByRole('region', { name: /Tuesday, 26 January/ })
    expect(within(panel).getByText('Holiday · Republic Day')).toBeInTheDocument()
    expect(within(panel).getByText('Public holiday · classes closed')).toBeInTheDocument()
  })

  it('treats a half day as a working day', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(day('2027-01-27'))
    const panel = screen.getByRole('region', { name: /Wednesday, 27 January/ })
    expect(within(panel).getByText('Half day · Closes at 1 pm')).toBeInTheDocument()
  })
})

describe('what each person sees', () => {
  it('lets admins and moderators add, edit and delete', async () => {
    const user = userEvent.setup()
    setup()
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeInTheDocument()
    await user.click(day('2027-01-26'))
    expect(screen.getByRole('button', { name: 'Edit Republic Day' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Republic Day' })).toBeInTheDocument()
  })

  it('gives staff the calendar to read with nothing to change', async () => {
    const user = userEvent.setup()
    setup({ canEdit: false, isManager: false })
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).not.toBeInTheDocument()
    await user.click(day('2027-01-26'))
    expect(screen.queryByRole('button', { name: 'Add to this day' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument()
  })

  it('shows leave to everyone, with the note only when the database sent it', async () => {
    const user = userEvent.setup()
    const { unmount } = setup()
    await user.click(day('2027-01-13'))
    expect(screen.getAllByText('wedding').length).toBeGreaterThan(0)
    unmount()

    // What get_calendar sends staff for someone else's leave: the note is empty.
    const redacted: CalendarData = {
      ...data,
      events: data.events.map((e) => (e.kind === 'leave' ? { ...e, note: '' } : e)),
    }
    setup({ data: redacted, canEdit: false, isManager: false })
    await user.click(day('2027-01-13'))
    expect(screen.getAllByText('Priya Raman on leave').length).toBeGreaterThan(0)
    expect(screen.queryByText('wedding')).not.toBeInTheDocument()
  })

  it('links managers to the day in Daily updates, and staff only to today', async () => {
    const user = userEvent.setup()
    const { unmount } = setup({ initialDate: '2027-01-08' })
    expect(screen.getByRole('link', { name: /Open 8 Jan in Daily updates/ })).toHaveAttribute(
      'href',
      '/daily-updates?view=team&date=2027-01-08',
    )
    unmount()

    setup({ isManager: false, canEdit: false, initialDate: '2027-01-08' })
    expect(screen.queryByRole('link', { name: /in Daily updates/ })).not.toBeInTheDocument()
    await user.click(day('2027-01-09'))
    expect(screen.queryByRole('link', { name: /in Daily updates/ })).not.toBeInTheDocument()
  })
})

describe('views and layers', () => {
  it('switches to the agenda and the year, which list the same entries', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Agenda' }))
    // The agenda is the one ordered list on the page; it lists the days that have something on them.
    const agenda = document.querySelector('ol')!
    expect(within(agenda).getByText('Republic Day')).toBeInTheDocument()
    expect(within(agenda).getByText('Python starts')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Year' }))
    expect(screen.getByRole('heading', { level: 2, name: '2027' })).toBeInTheDocument()
    // The half-day closing at 1 pm counts as a closure; the leave and the batch do not.
    expect(screen.getByText(/2027: 1 public holiday, 1 office closure so far\./)).toBeInTheDocument()
  })

  it('hides a kind when its button is turned off, and the count follows the month', async () => {
    const user = userEvent.setup()
    setup()
    const leaveButton = screen.getByRole('button', { name: /^Leave 2$/ })
    expect(leaveButton).toHaveAttribute('aria-pressed', 'true')
    expect(day('2027-01-13')).toHaveAccessibleName(/on leave/)
    await user.click(leaveButton)
    expect(leaveButton).toHaveAttribute('aria-pressed', 'false')
    // The cell's own description follows what the grid draws.
    expect(day('2027-01-13')).not.toHaveAccessibleName(/on leave/)
  })
})

describe('the header pills', () => {
  it('shows the three answers as one-line pills, each with its sentence for a screen reader', () => {
    setup()
    const list = screen.getByRole('list', { name: 'At a glance' })
    const pills = within(list).getAllByRole('listitem')
    expect(pills).toHaveLength(3)
    expect(pills[0]).toHaveTextContent('Next day off')
    expect(pills[0]).toHaveTextContent('Republic Day · in 16 days')
    expect(pills[1]).toHaveTextContent('Out today')
    expect(pills[1]).toHaveTextContent('Everyone is in')
    expect(pills[2]).toHaveTextContent('working days left')
  })
})

describe('today and the selected day', () => {
  it('marks today on its number and the selected day on its cell, and the two are different days here', () => {
    setup()
    const todayCell = document.querySelector('[data-date="2027-01-10"]') as HTMLElement
    const selectedCell = document.querySelector('[data-date="2027-01-13"]') as HTMLElement
    expect(todayCell).toHaveAttribute('aria-current', 'date')
    expect(selectedCell).not.toHaveAttribute('aria-current')
    expect(todayCell.querySelector('.ring-\\[var\\(--g1\\)\\]')).not.toBeNull()
    expect(selectedCell.className).toContain('--cal-select')
    expect(todayCell.className).not.toContain('--cal-select')
  })

  it('says Selected day in the side panel, and Today with a dot when the selected day is today', async () => {
    const user = userEvent.setup()
    setup()
    const panel = screen.getByRole('complementary', { name: 'Selected day' })
    expect(within(panel).getByText('Selected day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(within(panel).getByText('Today')).toBeInTheDocument()
    expect(within(panel).queryByText('Selected day')).not.toBeInTheDocument()
  })
})

describe('the words on a bar', () => {
  it('puts the kind in front of a short name and keeps the whole title in the tooltip', () => {
    setup()
    const cell = document.querySelector('[data-date="2027-01-26"]') as HTMLElement
    const bar = cell.querySelector('[title]') as HTMLElement
    expect(bar).toHaveTextContent('Holiday · Republic Day')
    expect(bar).toHaveAttribute('title', 'Republic Day · Public holiday · classes closed')
    const leave = (document.querySelector('[data-date="2027-01-12"]') as HTMLElement).querySelector('[title]')
    expect(leave).toHaveTextContent('Leave · Priya')
    expect(leave).toHaveAttribute('title', expect.stringContaining('Priya Raman on leave'))
  })
})

describe('the keyboard shortcuts button', () => {
  it('opens the list from the toolbar and closes on Escape with the focus back on the button', async () => {
    const user = userEvent.setup()
    setup()
    const button = screen.getByRole('button', { name: 'Keyboard shortcuts' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: 'Keyboard shortcuts for the month' })).not.toBeInTheDocument()
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const list = screen.getByRole('group', { name: 'Keyboard shortcuts for the month' })
    expect(list).toHaveTextContent('Previous or next month')
    expect(button).toHaveAttribute('aria-controls', list.id)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Keyboard shortcuts for the month' })).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('closes on a click anywhere else, and is only offered on the month', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
    await user.click(document.body)
    expect(screen.queryByRole('group', { name: 'Keyboard shortcuts for the month' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Agenda' }))
    expect(screen.queryByRole('button', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
  })
})

describe('coming up', () => {
  it('shows batches that end together as one line with how many', () => {
    setup({
      data: {
        ...data,
        batches: [
          { kind: 'end', date: '2027-01-30', course: 'Elite Course', batch: 'B1', students: 4 },
          { kind: 'end', date: '2027-01-30', course: 'Elite Course', batch: 'B2', students: 3 },
        ],
      },
    })
    const coming = screen.getByRole('region', { name: 'Coming up entries' })
    expect(within(coming).getAllByText('Elite Course ends')).toHaveLength(1)
    expect(within(coming).getByText('2 batches')).toBeInTheDocument()
  })
})
