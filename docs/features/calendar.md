# Team calendar

One calendar for the academy: public holidays, days the office is closed, people's leave and events. It is at **Team > Calendar** in the sidebar and is open to admins, moderators and staff.

## What it shows

- **Public holiday** and **Office closed**: set by an admin or moderator. A whole day off, or a half day (which stays a working day). Each has a switch for student classes: _No classes_ (the default) or _Classes run as usual_.
- **Leave**: either added on the calendar by an admin or moderator, or marked by the person in Daily updates ("On leave today"). Leave marked in Daily updates appears on the calendar by itself and is not stored twice. A person's leave days in a row show as one bar, even across a Sunday.
- **Event**: shown on the calendar only (a review, an exam).
- **Batches**: the days batches start and end, read from the students' enrolments. A limited staff member sees only the courses they may see.

Everything is drawn with a shape as well as a colour (diamond, square, circle, triangle), so no meaning rests on colour alone. Holidays are rose, not amber, because amber already means "needs action" elsewhere in the app.

## Views

Month, Week, Agenda and Year share the same entries. The server loads one whole year at a time, so moving between months and views is instant; going past New Year loads the next year.

- **Month**: a grid of days. A multi-day entry is one bar that keeps its row across the days. Each bar starts with a short word for what it is and then a concise name ("Holiday · Republic Day", "Leave · Priya", "Ends · Elite"); a name that is still too long for the bar is cut, and hovering the bar shows the whole title, what it is and when. A day shows as many entries as fit (about three on a tall screen) and then says "+n more"; select the day for the full list. On a phone each day shows a few shapes; tap it for the names.
- **Week**: the seven days Monday to Sunday as day tiles, each holding everything on that day as a card with the same kind word and name as a month bar (a multi-day entry is a card on each day it covers, with its dates). The week is the one to open when a day has more on it than a month cell can show. From 1536 pixels wide the seven tiles stand side by side and fill the window; on a narrower screen each day is a row, with its date on the left and its cards beside it; on a phone the days stack. If a week has more than the window holds, the week area scrolls on its own and the page does not. `?view=week&date=YYYY-MM-DD` opens a given week.
- **Agenda**: the month as a list of the days that have something on them.
- **Year**: twelve small months with the days off marked. This is the page to print or share as the yearly holiday list. Each month's name opens that month.

The three pills above the calendar answer the questions people open it for: the next day off, who is away today, and how many working days are left this month. The day panel on the right shows the selected day, whether the team works that day, and everything on it. Today and the selected day look different: today is the number with an accent ring and dot, the selected day is the lifted, outlined cell, and the day panel's header uses the same lifted surface. "Coming up" lists the next six things; batches of one course that start or end on the same day are one line with a count ("Elite Course ends · 2 batches").

In dark mode the calendar uses its own layered slate surfaces (page, panels, raised cards and the selected day, each a step lighter). They are set in one place, `modules/calendar/calendar.css`, and light mode is unchanged.

### Searching

The magnifier in the toolbar (or the `/` key from anywhere that is not a text field) opens a search panel. Type a name, a person, a course or a kind ("holiday", "leave") and every word must match. Up to eight matches are listed, upcoming ones soonest first and then past ones latest first; entries that repeat (several batches of one course ending on the same day) are one row with a count. Pick one with the arrow keys and Enter, or a click, and the calendar moves to that day in the view you are in (today, if the entry covers today). Search covers the year that is loaded and ignores which layers are switched on, so a hidden kind still turns up. It is a combobox: the field keeps focus, the list is announced as it changes, and Escape closes it and puts the focus back on the button.

### Moving between periods

Month and Week slide sideways when you move forward or back (in from the right going forward, from the left going back). Only the period changes direction: selecting a day inside the month does not animate. The slide is off for people who ask their system for reduced motion, and it never remounts the grid, so measuring and keyboard focus are untouched.

### On one screen

On a screen 1280 pixels wide or more, the whole page fits the window with no scrolling: the pills, the month (or week) and the side panel. The weeks share the height equally and each day shows as many entries as fit. If the selected day has a lot on it, the side panel scrolls on its own; the page never does. On a narrower or very short screen the page scrolls as usual, and on a very short screen "Coming up" gives way to the selected day.

### Keyboard

The month grid follows the W3C date grid pattern: one tab stop, and the arrow keys move by a day or a week. Home and End go to the ends of the week, Page Up and Page Down change month, and Shift with those changes year. The week view is the same pattern with a week as the unit: Page Up and Page Down move a week, and Shift with those moves a month. The shortcuts are also listed in a popover opened by the keyboard button in the toolbar (it lists the ones for the view you are on) (Escape or a click elsewhere closes it); the grid itself is described to a screen reader whether or not the popover is open. The month heading is a polite live region, so a screen reader hears the month change. Each day's name lists what is on it ("Tuesday, 26 January, Republic Day").

## Who can do what

| Action                                 | Admin | Moderator | Staff |
| -------------------------------------- | ----- | --------- | ----- |
| Read the calendar                      | Yes   | Yes       | Yes   |
| Add, change or delete a calendar entry | Yes   | Yes       | No    |
| See the note on someone else's leave   | Yes   | Yes       | No    |
| See their own leave note               | Yes   | Yes       | Yes   |
| Mark their own leave in Daily updates  | Yes   | Yes       | Yes   |

The note on a leave entry is a private reason. The database function `get_calendar` leaves it out for staff, so it is not in the page or the API response, and the daily-update text behind a leave day is never returned: only the day and the person.

## Adding an entry

**Add to calendar** (or **Add to this day**) opens one form: what it is, a name (leave takes a person instead), the dates, the half-day and student-class choices for days off, and an optional note.

- **Tap to fill** offers the fixed-date national days (New Year's Day, Republic Day, Independence Day, Gandhi Jayanti, Christmas) with their date, and Pongal and Deepavali with the name only. Dates that move every year are never filled in for you: check them against the government list.
- **Heads-up** warns, without blocking, about things worth a second look: leave on a holiday, someone else already off, a holiday on a weekly off, a second holiday on the same day, a batch starting or ending on a day classes close.
- **What this changes** says in plain words what saving does: that it is shown on the calendar, that daily-update reminders skip a day off (and leave), and, when classes close, that only an admin can mark attendance that day and automatic batch end dates move to the last day before it.

## Working days for the team

One rule decides whether the team works a day, kept in the database (`is_working_day`) and mirrored for drawing the calendar (`modules/calendar/off-days.ts`):

- **Sunday is the weekly off. Every Saturday is a working day** for admins, moderators and staff (decision 2026-12-23). Only students' classes vary, and those follow each batch's own class days.
- A **whole-day public holiday or office closure** is a day off for the team. A **half day** is still a working day. An **event** and **one person's leave** do not make a day off for the team.

What follows the rule today:

- **The 6 pm daily-update reminder** is not sent on a day off, and not to anyone the calendar has on leave that day.
- **Daily updates screens**: your own week marks a holiday or closure ("Holiday", "Office closed") and a day the calendar has you on leave, and neither counts as a day you owe. The managers' week grid marks the holiday column and shows people on leave as on leave. The managers' day view says a day off is a day off, waits on nobody, and lists people the calendar has on leave instead of counting them missing. An update can still be posted on any day, and one posted on a holiday still shows.
- **The dashboard**: the "last working day" the team panel reports on skips a holiday, a person on leave is not counted as missing, and the update nudge is not shown for a holiday or a leave day.

If the calendar cannot be read, these screens fall back to treating only Sunday as a day off, so a calendar problem never blocks the page.

## Student classes

Student classes are a separate question from the team's days off. A whole-day holiday or closure closes classes unless its **classes closed** switch is turned off; a half day never does. The team's Sunday does not close classes: each student's own class days decide which weekdays they attend. What follows a closed day:

- **Batch end dates.** An automatic end date never lands on a closed day. Like a weekend, the closed day is skipped and the date moves **earlier**, to the last day the batch meets. It never moves later, so a batch does not run longer than it was promised. A date typed in by hand stays exactly as typed, and a batch that has already ended keeps its date. Adding, moving or removing a closing entry works the dates of the batches that have not ended out again, and each change is an ordinary update of the student, so it is in the audit log. A closure in the middle of a batch changes nothing; only one on the last day (or the days just before it) does. The registration form and the edit form show the same date the database will save, and say why when a holiday moved it.
- **Attendance.** On a closed day the roster says why nobody is expected ("Classes are closed on Friday 15 Aug: Independence Day") and leaves unmarked students off the list. Marks that are already there stay on the list. Only an admin can mark attendance for a new student that day: **Mark anyway** shows the full roster for a make-up class, and anything saved then counts like any other session. The database enforces this, so the API answers 403 `CLASSES_CLOSED` to anyone else. Changing or clearing a mark that already exists is never blocked, and scripts with no signed-in person (backfills, the database's own jobs) are not held to it.
- **The log sheet** prints **H** (holiday, no class) on a closed class day with no record, with a legend entry. A day with a record keeps it.
- **Percentages** need no change: they are worked out from the sessions that were marked, so a closed day nobody marked never counted against anyone. A make-up class an admin marked was held, so it counts.

If the calendar cannot be read, the attendance page treats the day as open and the forms leave holidays out of the estimate, so a calendar problem never blocks marking or registering.

## Data and API

- Tables `calendar_events` and `calendar_weekly_off` (Sunday every week). Nothing signed in reads or writes them directly: the page reads through `get_calendar(from, to)` (at most 400 days, so the page asks for a year plus a week either side) and writes through `save_calendar_event` and `delete_calendar_event`, which need an admin or moderator with a confirmed sign-in code. Every change is in the audit log.
- The student pages read `get_class_closures(from, to)` (team members, at most 2000 days): the days classes are closed, each with the name of its entry. The registration page, the student page (log sheet and edit form) and the attendance page use it. `classes_closed_on(date)`, `refresh_automatic_batch_ends()` and `batch_end_for(...)` are for the database's own triggers and are not callable by signed-in users.
- The daily updates pages and the dashboard read `get_working_calendar(from, to)` (team members, at most 62 days): the days the team does not work, with the reason and the holiday's name, and the days people are on leave. `is_working_day(date)` is the same rule for the database's own jobs (the reminder) and is not callable by signed-in users.
- `POST /api/calendar` adds an entry (201), `PUT /api/calendar` changes one (with its `id`), `DELETE /api/calendar?id=` removes one. Answers: 400 for a bad date, name, person or note (with the database's message), 404 when the entry is already gone, 409 when the same thing is already on the calendar for that day, 403 for staff.
- Permission resource `calendar` in `lib/auth/permissions.ts`: read for all three roles; create, update and delete for admins and moderators.
- Code: `modules/calendar/` (pure logic in `grid.ts`, `off-days.ts`, `working.ts`, `closures.ts`, `items.ts`, `search.ts` and `form.ts`; screens in `components/`, including `WeekView.tsx`, `CalendarSearch.tsx` and the `useSlide.ts` hook), the page `app/(dashboard)/calendar/page.tsx` and the route `app/api/calendar/route.ts`.

## Still to come

- Later: a holiday-only calendar feed and a student-facing holiday list. Leave is never put in a feed.
- Not planned: dragging an entry from one day to another. Moving a holiday moves batch end dates and the working-day rule, so a change stays an explicit edit with its confirmation.

There is no Settings screen for the weekly off: the team's Saturdays are all working days and Sunday is always off, so nothing needs changing. The `calendar_weekly_off` table can still be edited in the database if that ever changes, and the rule honours it.
