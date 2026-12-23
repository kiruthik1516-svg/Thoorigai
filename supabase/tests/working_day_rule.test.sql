-- Tests for 20270101120000_working_day_rule: the team's working-day rule, what the app reads, and the reminder.
begin;
select plan(46);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000012a1', 'wd-admin@example.test', '{"role":"admin"}', '{"full_name":"WD Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000012c1', 'wd-leave@example.test', '{"role":"staff"}', '{"full_name":"WD On Leave"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000012c2', 'wd-staff@example.test', '{"role":"staff"}', '{"full_name":"WD Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000012c3', 'wd-gone@example.test', '{"role":"staff"}', '{"full_name":"WD Disabled"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000012d1', 'wd-pending@example.test', '{}', '{"full_name":"WD Pending"}', 'authenticated', 'authenticated');
update public.profiles set disabled_at = now() where id = '00000000-0000-4000-8000-0000000012c3';

-- January and February 2027: 14 Jan is a Thursday, 16 Jan a Saturday, 17 Jan a Sunday; 1 Feb is a Monday.
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes, user_id)
values
  ('holiday', 'Pongal', '2027-01-14', '2027-01-15', false, true, null),
  ('closed', 'Water cut', '2027-02-02', '2027-02-02', false, true, null),
  ('holiday', 'Early close', '2027-02-03', '2027-02-03', true, false, null),
  ('event', 'Workshop', '2027-02-04', '2027-02-04', false, false, null),
  ('leave', 'On leave', '2027-02-08', '2027-02-10', false, false, '00000000-0000-4000-8000-0000000012c1'),
  ('leave', 'On leave', '2027-02-08', '2027-02-09', false, false, '00000000-0000-4000-8000-0000000012c3');

-- ── The rule ─────────────────────────────────────────────────────────────────
select is(public.is_working_day('2027-02-01'), true, 'a Monday is a working day');
select is(public.is_working_day('2027-01-16'), true, 'every Saturday is a working day for the team');
select is(public.is_working_day('2027-01-17'), false, 'Sunday is the weekly off');
select is(public.is_working_day('2027-01-14'), false, 'the first day of a public holiday is a day off');
select is(public.is_working_day('2027-01-15'), false, 'so is the second day of a two-day holiday');
select is(public.is_working_day('2027-01-18'), true, 'the day after the holiday is a working day');
select is(public.is_working_day('2027-02-02'), false, 'a day the office is closed is a day off');
select is(public.is_working_day('2027-02-03'), true, 'a half day is still a working day');
select is(public.is_working_day('2027-02-04'), true, 'an event does not make a day off');
select is(public.is_working_day('2027-02-09'), true, 'one person''s leave does not make a day off for the team');
select is(public.is_working_day(null), false, 'no date is not a working day');

-- A weekly off can still name which Saturdays (the 2nd and 4th): the rule honours it if the table says so.
insert into public.calendar_weekly_off (weekday, weeks) values (6, array[2, 4]::smallint[]);
select is(public.is_working_day('2027-01-02'), true, 'the 1st Saturday works when only the 2nd and 4th are off');
select is(public.is_working_day('2027-01-09'), false, 'the 2nd Saturday is off');
select is(public.is_working_day('2027-01-16'), true, 'the 3rd Saturday works');
select is(public.is_working_day('2027-01-23'), false, 'the 4th Saturday is off');
delete from public.calendar_weekly_off where weekday = 6;
select is(public.is_working_day('2027-01-09'), true, 'with the Saturday rows gone, every Saturday works again');

select ok(not has_function_privilege('authenticated', 'public.is_working_day(date)', 'EXECUTE'),
  'signed-in users cannot call the rule directly');
select ok(not has_function_privilege('anon', 'public.is_working_day(date)', 'EXECUTE'),
  'anonymous callers cannot call the rule');
select ok(has_function_privilege('service_role', 'public.is_working_day(date)', 'EXECUTE'),
  'the service role can call the rule');

-- ── What the app reads ───────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000012c2","role":"authenticated"}', true);

select lives_ok($$ select public.get_working_calendar('2027-01-13', '2027-01-18') $$,
  'a staff member reads the working calendar');
select is(
  (select r->>'reason' from jsonb_array_elements(public.get_working_calendar('2027-01-13', '2027-01-18')->'offDays') r
    where r->>'date' = '2027-01-14'),
  'holiday', 'a public holiday is listed as a holiday');
select is(
  (select r->>'title' from jsonb_array_elements(public.get_working_calendar('2027-01-13', '2027-01-18')->'offDays') r
    where r->>'date' = '2027-01-15'),
  'Pongal', 'each day of a holiday carries its name');
select is(
  (select jsonb_array_length(public.get_working_calendar('2027-01-13', '2027-01-18')->'offDays')),
  3, 'the two holiday days and the Sunday are the days off in that week');
select is(
  (select r->>'reason' from jsonb_array_elements(public.get_working_calendar('2027-01-13', '2027-01-18')->'offDays') r
    where r->>'date' = '2027-01-17'),
  'weekly-off', 'Sunday is listed as the weekly off');
select ok(
  (select (r->>'title') is null from jsonb_array_elements(public.get_working_calendar('2027-01-13', '2027-01-18')->'offDays') r
    where r->>'date' = '2027-01-17'),
  'the weekly off has no name');
select is(
  (select (r->>'reason') || ' / ' || (r->>'title')
     from jsonb_array_elements(public.get_working_calendar('2027-02-01', '2027-02-05')->'offDays') r),
  'closed / Water cut', 'a closure is listed as closed, with its name');
select is(
  (select count(*)::int from jsonb_array_elements(public.get_working_calendar('2027-01-13', '2027-02-05')->'offDays') r
    where r->>'date' in ('2027-01-16', '2027-02-03', '2027-02-04')),
  0, 'a Saturday, a half day and an event are not days off');

select is(
  (select count(*)::int from jsonb_array_elements(public.get_working_calendar('2027-02-08', '2027-02-11')->'leave')),
  3, 'leave is one row per person per day, and a disabled person''s leave is left out');
select is(
  (select count(*)::int from jsonb_array_elements(public.get_working_calendar('2027-02-09', '2027-02-09')->'leave') r
    where r->>'userId' = '00000000-0000-4000-8000-0000000012c1' and r->>'date' = '2027-02-09'),
  1, 'asking for one day returns the leave on that day only');
select is(
  (select count(*)::int from jsonb_array_elements(public.get_working_calendar('2027-02-11', '2027-02-12')->'leave')),
  0, 'there is no leave after it ends');

select throws_ok($$ select public.get_working_calendar('2027-01-01', '2027-03-05') $$, '22023', null,
  'more than 62 days is refused');
select throws_ok($$ select public.get_working_calendar('2027-02-05', '2027-02-01') $$, '22023', null,
  'a range that ends before it starts is refused');
select lives_ok($$ select public.get_working_calendar('2027-01-01', '2027-03-04') $$,
  'exactly 62 days is allowed');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000012d1","role":"authenticated"}', true);
select throws_ok($$ select public.get_working_calendar('2027-01-13', '2027-01-18') $$, '42501', null,
  'someone without a team role cannot read it');
reset role;
select ok(not has_function_privilege('anon', 'public.get_working_calendar(date, date)', 'EXECUTE'),
  'anonymous callers cannot read the working calendar');

-- ── The reminder follows the rule ────────────────────────────────────────────
create temp view wd_reminders as
  select user_id, entity_id from public.notifications
   where entity_type = 'daily_update_reminder'
     and user_id::text like '00000000-0000-4000-8000-0000000012%';

select is(public.send_daily_update_reminders('2027-01-14'), 0, 'no reminders on a public holiday');
select is(public.send_daily_update_reminders('2027-02-02'), 0, 'no reminders on a day the office is closed');
select is(public.send_daily_update_reminders('2027-01-17'), 0, 'no reminders on a Sunday');

select ok(public.send_daily_update_reminders('2027-01-16') >= 2, 'reminders go out on a Saturday');
select is((select count(*)::int from wd_reminders where entity_id = '2027-01-16'), 3,
  'the whole test team is reminded on a Saturday (the disabled account is not)');

select ok(public.send_daily_update_reminders('2027-02-03') >= 2, 'reminders go out on a half day');

select ok(public.send_daily_update_reminders('2027-02-08') >= 2, 'reminders go out on the first day of someone''s leave');
select is((select count(*)::int from wd_reminders where entity_id = '2027-02-08'), 2,
  'the person on leave is not reminded; the others are');
select ok(not exists (select 1 from wd_reminders
                       where entity_id = '2027-02-08' and user_id = '00000000-0000-4000-8000-0000000012c1'),
  'the one left out is the one on leave');

select ok(public.send_daily_update_reminders('2027-02-11') >= 2, 'reminders go out once the leave is over');
select ok(exists (select 1 from wd_reminders
                   where entity_id = '2027-02-11' and user_id = '00000000-0000-4000-8000-0000000012c1'),
  'the person is reminded again after their leave');

select * from finish();
rollback;
