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

describe('the week view', () => {
  const openWeek = async (user: ReturnType<typeof userEvent.setup>) => {
    setup()
    await user.click(screen.getByRole('button', { name: 'Week' }))
  }

  it('shows the seven days of the selected day’s week with what is on each, and a heading that names the week', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    expect(screen.getByRole('heading', { level: 2, name: '11–17 Jan 2027' })).toBeInTheDocument()
    const week = screen.getByRole('group', { name: 'Week of 11–17 Jan 2027' })
    const tiles = within(week).getAllByRole('button')
    expect(tiles.map((tile) => tile.getAttribute('data-date'))).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ])
    // Three days of leave, one card each, with the kind and the person's first name as on a month bar.
    const cards = within(week).getAllByText('Priya')
    expect(cards).toHaveLength(3)
    expect(within(week).getAllByText('Leave')).toHaveLength(3)
    expect(tiles[2]).toHaveAccessibleName(/Wednesday, 13 January, 1 entry/)
    expect(tiles[0]).toHaveAccessibleName(/Monday, 11 January, nothing scheduled/)
    expect(tiles[6]).toHaveAccessibleName(/weekly off/)
  })

  it('has one tab stop on the selected day, and marks the selected day and today differently', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    const tiles = () => within(screen.getByRole('group', { name: /^Week of/ })).getAllByRole('button')
    expect(
      tiles()
        .filter((tile) => tile.getAttribute('tabindex') === '0')
        .map((tile) => tile.dataset.date),
    ).toEqual(['2027-01-13'])
    expect(tiles()[2]).toHaveAttribute('aria-pressed', 'true')
    // Today (Sunday the 10th) is not in this week, so nothing here is marked as today.
    expect(tiles().some((tile) => tile.hasAttribute('aria-current'))).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Previous week' }))
    // In the week before, today is marked on its own tile and the selected day is still the 13th's neighbour (the 6th).
    const today = tiles().find((tile) => tile.dataset.date === '2027-01-10')!
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today).toHaveAttribute('aria-pressed', 'false')
    expect(tiles().filter((tile) => tile.getAttribute('aria-pressed') === 'true')).toHaveLength(1)
  })

  it('names the arrows for what they move by: a week in the week view, a month in the month view', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next week' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next month' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: 'Next month' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next week' })).not.toBeInTheDocument()
  })

  it('moves a week at a time with the arrows in the toolbar, and back to today', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByRole('heading', { level: 2, name: '18–24 Jan 2027' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Previous week' }))
    await user.click(screen.getByRole('button', { name: 'Previous week' }))
    expect(screen.getByRole('heading', { level: 2, name: '4–10 Jan 2027' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('heading', { level: 2, name: '4–10 Jan 2027' })).toBeInTheDocument()
  })

  it('moves by a day with the arrows and by a week with Page Down, keeping the focus on the day', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    document.querySelector<HTMLElement>('[data-date="2027-01-13"]')!.focus()
    await user.keyboard('{ArrowRight}')
    expect(document.querySelector('[data-date="2027-01-14"]')).toHaveFocus()
    await user.keyboard('{PageDown}')
    expect(document.querySelector('[data-date="2027-01-21"]')).toHaveFocus()
    expect(screen.getByRole('heading', { level: 2, name: '18–24 Jan 2027' })).toBeInTheDocument()
  })

  it('selects a day when its header is pressed, and the side panel follows', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    await user.click(document.querySelector('[data-date="2027-01-15"]')!)
    const panel = screen.getByRole('complementary', { name: 'Selected day' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Friday, 15 January' })).toBeInTheDocument()
  })

  it('counts the layers for the week, and the shortcuts button lists the week’s keys', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    expect(screen.getByRole('button', { name: /^Leave 1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Public holiday 0$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
    const keys = screen.getByRole('group', { name: 'Keyboard shortcuts for the week' })
    expect(keys).toHaveTextContent('Previous or next week')
    expect(keys).not.toHaveTextContent('Previous or next year')
  })

  it('is described to a screen reader by its own keys', async () => {
    const user = userEvent.setup()
    await openWeek(user)
    expect(screen.getByRole('group', { name: /^Week of/ })).toHaveAttribute('aria-describedby', 'calendar-keys')
    expect(document.getElementById('calendar-keys')).toHaveTextContent('Page Down change week')
  })

  it('is what the address asks for when it says view=week', () => {
    setup({ initialView: 'week' })
    expect(screen.getByRole('group', { name: 'Week of 11–17 Jan 2027' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })
})

describe('sliding between months and weeks', () => {
  it('plays no slide when the page opens, and slides in from the right going forward and the left going back', async () => {
    const user = userEvent.setup()
    setup()
    const grid = () => screen.getByRole('grid')
    expect(grid().className).not.toMatch(/cal-slide/)
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(grid()).toHaveClass('cal-slide-next')
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(grid()).toHaveClass('cal-slide-prev')
    expect(grid()).not.toHaveClass('cal-slide-next')
  })

  it('does not slide when only the selected day changes inside the month', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(document.querySelector('[data-date="2027-01-20"]')!)
    expect(screen.getByRole('grid').className).not.toMatch(/cal-slide/)
  })

  it('slides the week too, and takes the class off when the animation ends', async () => {
    const user = userEvent.setup()
    setup({ initialView: 'week' })
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    const week = screen.getByRole('group', { name: /^Week of/ })
    expect(week).toHaveClass('cal-slide-next')
    week.dispatchEvent(new Event('animationend'))
    expect(week.className).not.toMatch(/cal-slide/)
  })
})

describe('searching the calendar', () => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    setup()
    await user.click(screen.getByRole('button', { name: 'Search the calendar' }))
    return screen.getByRole('combobox', { name: 'Search the calendar' })
  }

  it('opens from the toolbar with the box focused, says what it searches, and shows nothing until you type', async () => {
    const user = userEvent.setup()
    const box = await open(user)
    expect(box).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Search the calendar' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/Searches 2027/)).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('opens with the slash key from anywhere on the page, but not while typing in a field', async () => {
    const user = userEvent.setup()
    setup()
    await user.keyboard('/')
    expect(screen.getByRole('combobox', { name: 'Search the calendar' })).toHaveFocus()
    await user.keyboard('re')
    expect(screen.getByRole('combobox')).toHaveValue('re') // a slash typed in the box would stay in the box
    await user.type(screen.getByRole('combobox'), '/')
    expect(screen.getByRole('combobox')).toHaveValue('re/')
  })

  it('lists the matches with their kind and day, and goes to the one you press Enter on', async () => {
    const user = userEvent.setup()
    const box = await open(user)
    await user.type(box, 'republic')
    const list = screen.getByRole('listbox', { name: 'Matches' })
    const options = within(list).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Republic Day')
    expect(options[0]).toHaveTextContent('Public holiday · 26 Jan')
    expect(screen.getByText('1 match')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    const panel = screen.getByRole('complementary', { name: 'Selected day' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Tuesday, 26 January' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(document.querySelector('[data-date="2027-01-26"]')).toHaveFocus()
  })

  it('moves through the matches with the arrows while the focus stays in the box, and a click picks one', async () => {
    const user = userEvent.setup()
    const box = await open(user)
    await user.type(box, 'leave')
    const options = screen.getAllByRole('option')
    expect(options.length).toBeGreaterThan(1)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    expect(box).toHaveAttribute('aria-activedescendant', options[1].id)
    expect(box).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(options[options.length - 1]).toHaveAttribute('aria-selected', 'true')
    await user.click(options[0])
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('says so when nothing matches, and finds an entry whose layer is turned off', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: /^Public holiday 1$/ })) // turn the holiday layer off
    await user.click(screen.getByRole('button', { name: 'Search the calendar' }))
    const box = screen.getByRole('combobox')
    await user.type(box, 'zzz')
    expect(screen.getByText(/Nothing in 2027 matches “zzz”/)).toBeInTheDocument()
    await user.clear(box)
    await user.type(box, 'republic')
    expect(screen.getAllByRole('option')).toHaveLength(1)
  })

  it('closes on Escape with the focus back on the button, and on a click elsewhere', async () => {
    const user = userEvent.setup()
    await open(user)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search the calendar' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Search the calendar' }))
    await user.click(document.body)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
