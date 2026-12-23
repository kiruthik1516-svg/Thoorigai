# Team calendar

One calendar for the academy: public holidays, days the office is closed, people's leave and events. It is at **Team > Calendar** in the sidebar and is open to admins, moderators and staff.

## What it shows

- **Public holiday** and **Office closed**: set by an admin or moderator. A whole day off, or a half day (which stays a working day). Each has a switch for student classes: _No classes_ (the default) or _Classes run as usual_.
- **Leave**: either added on the calendar by an admin or moderator, or marked by the person in Daily updates ("On leave today"). Leave marked in Daily updates appears on the calendar by itself and is not stored twice. A person's leave days in a row show as one bar, even across a Sunday.
- **Event**: shown on the calendar only (a review, an exam).
- **Batches**: the days batches start and end, read from the students' enrolments. A limited staff member sees only the courses they may see.

Everything is drawn with a shape as well as a colour (diamond, square, circle, triangle), so no meaning rests on colour alone. Holidays are rose, not amber, because amber already means "needs action" elsewhere in the app.

## Views

Month, Agenda and Year share the same entries. The server loads one whole year at a time, so moving between months and views is instant; going past New Year loads the next year.

- **Month**: a grid of days. A multi-day entry is one bar that keeps its row across the days. A day with more than three entries says "+n more"; select the day for the full list. On a phone each day shows a few shapes; tap it for the names.
- **Agenda**: the month as a list of the days that have something on them.
- **Year**: twelve small months with the days off marked. This is the page to print or share as the yearly holiday list. Each month's name opens that month.

The three tiles above the calendar answer the questions people open it for: the next day off, who is away today, and how many working days are left this month. The day panel on the right shows the selected day, whether the team works that day, and everything on it.

### Keyboard

The month grid follows the W3C date grid pattern: one tab stop, and the arrow keys move by a day or a week. Home and End go to the ends of the week, Page Up and Page Down change month, and Shift with those changes year. The month heading is a polite live region, so a screen reader hears the month change. Each day's name lists what is on it ("Tuesday, 26 January, Republic Day").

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
- **What this changes** says in plain words what saving does. For now that is only: it is shown on the calendar.

## What it does not do yet

The calendar is a reference for now. Daily-update reminders, the week grids, attendance, the attendance log sheet and batch end dates do not follow it yet; they still treat only Sunday as a day off. The saved choices (a holiday, and whether classes close) are stored so the next parts can use them. The page says so in its header, and the form warns when a holiday lands on a batch start or end. That note comes out when the rule is wired in.

## Data and API

- Tables `calendar_events` and `calendar_weekly_off` (Sunday every week to start). Nothing signed in reads or writes them directly: the page reads through `get_calendar(from, to)` (at most 400 days, so the page asks for a year plus a week either side) and writes through `save_calendar_event` and `delete_calendar_event`, which need an admin or moderator with a confirmed sign-in code. Every change is in the audit log.
- `POST /api/calendar` adds an entry (201), `PUT /api/calendar` changes one (with its `id`), `DELETE /api/calendar?id=` removes one. Answers: 400 for a bad date, name, person or note (with the database's message), 404 when the entry is already gone, 409 when the same thing is already on the calendar for that day, 403 for staff.
- Permission resource `calendar` in `lib/auth/permissions.ts`: read for all three roles; create, update and delete for admins and moderators.
- Code: `modules/calendar/` (pure logic in `grid.ts`, `off-days.ts`, `items.ts` and `form.ts`; screens in `components/`), the page `app/(dashboard)/calendar/page.tsx` and the route `app/api/calendar/route.ts`.

## Still to come

1. One working-day rule shared by reminders, the week grids and the Settings > Calendar weekly-off screen (which Saturdays are off is still to be decided).
2. Attendance closes on holidays, the log sheet and percentages skip closed days, and batch end dates avoid holidays.
3. Later: a holiday-only calendar feed and a student-facing holiday list. Leave is never put in a feed.
