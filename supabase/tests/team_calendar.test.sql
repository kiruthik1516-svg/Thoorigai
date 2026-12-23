-- Tests for 20261231120000_team_calendar: who may read and change the calendar, and what it returns.
begin;
select plan(50);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000010a1', 'tc-admin@example.test', '{"role":"admin"}', '{"full_name":"TC Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000010b1', 'tc-mod@example.test', '{"role":"moderator"}', '{"full_name":"TC Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000010c1', 'tc-staff@example.test', '{"role":"staff"}', '{"full_name":"TC Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000010c2', 'tc-other@example.test', '{"role":"staff"}', '{"full_name":"TC Other"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000010d1', 'tc-pending@example.test', '{}', '{"full_name":"TC Pending"}', 'authenticated', 'authenticated');

-- Two courses with one student each, both starting 4 Jan 2027; TC Other sees only course A.
insert into public.courses (id, name, fee, duration)
values ('tc-a', 'TC Course A', 100000, '1 Month'), ('tc-b', 'TC Course B', 100000, '1 Month');
insert into public.course_trainers (course_id, trainer_id) values ('tc-a', '00000000-0000-4000-8000-0000000010c2');
update public.profiles set course_scope = 'assigned' where id = '00000000-0000-4000-8000-0000000010c2';
insert into public.students (name, phone, course, batch, batch_start_date, total, paid)
values ('TC Student A', '9000001001', 'TC Course A', 'B1', '2027-01-04', 100000, 0),
       ('TC Student B', '9000001002', 'TC Course B', 'B1', '2027-01-04', 100000, 0);

-- TC Staff marked a day as leave in Daily updates, with a reason that must never reach the calendar.
insert into public.daily_updates (user_id, work_date, status, done)
values ('00000000-0000-4000-8000-0000000010c1', '2027-01-12', 'leave', 'secret reason');

create temp table tc_ids (name text primary key, id uuid);
grant all on tc_ids to authenticated;

-- ── An admin adds entries ────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010a1","role":"authenticated"}', true);

select lives_ok(
  $$ select public.save_calendar_event(null, 'holiday', '  Republic   Day ', '2027-01-26') $$,
  'an admin adds a public holiday');
select lives_ok(
  $$ select public.save_calendar_event(null, 'closed', 'Closes at 1 pm', '2027-01-27', null, true) $$,
  'an admin adds a half-day closure');
select lives_ok(
  $$ select public.save_calendar_event(null, 'leave', 'ignored', '2027-01-06', '2027-01-07', false, true,
       '00000000-0000-4000-8000-0000000010c1', 'family function') $$,
  'an admin records someone''s leave');
select lives_ok(
  $$ select public.save_calendar_event(null, 'event', 'Year-end review', '2027-01-08') $$,
  'an admin adds an event');
select lives_ok(
  $$ select public.save_calendar_event(null, 'holiday', 'Local day', '2027-01-20', null, false, false) $$,
  'an admin adds a holiday on which classes still run');

reset role;
insert into tc_ids select 'republic', id from public.calendar_events where start_date = '2027-01-26';
insert into tc_ids select 'half', id from public.calendar_events where start_date = '2027-01-27';
insert into tc_ids select 'leave', id from public.calendar_events where kind = 'leave';
insert into tc_ids select 'event', id from public.calendar_events where kind = 'event';

select is((select title from public.calendar_events where start_date = '2027-01-26'), 'Republic Day',
  'the title is tidied (spaces collapsed and trimmed)');
select is((select end_date from public.calendar_events where start_date = '2027-01-26'), date '2027-01-26',
  'an entry without an end date is a single day');
select is((select closes_classes from public.calendar_events where start_date = '2027-01-26'), true,
  'a holiday closes classes unless the admin says otherwise');
select ok((select half_day and not closes_classes from public.calendar_events where start_date = '2027-01-27'),
  'a half day is still a working day: classes are not closed');
select ok((select title = 'On leave' and user_id = '00000000-0000-4000-8000-0000000010c1' and end_date = date '2027-01-07'
             from public.calendar_events where kind = 'leave'),
  'leave belongs to the person and runs over its dates');
select is((select created_by from public.calendar_events where start_date = '2027-01-26'),
  '00000000-0000-4000-8000-0000000010a1'::uuid, 'the entry remembers who added it');
select is((select closes_classes from public.calendar_events where start_date = '2027-01-20'), false,
  'a holiday can leave classes running');
select ok(exists (select 1 from public.audit_log where table_name = 'calendar_events' and action = 'insert'),
  'adding an entry is written to the audit log');

-- ── Changing and refusing ────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010a1","role":"authenticated"}', true);

select lives_ok(
  $$ select public.save_calendar_event((select id from tc_ids where name = 'republic'), 'holiday',
       'Republic Day (national)', '2027-01-26') $$,
  'an admin renames an entry');
reset role;
select is((select count(*)::int from public.calendar_events where title = 'Republic Day (national)'), 1,
  'the entry was changed, not copied');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010a1","role":"authenticated"}', true);

select throws_ok(
  $$ select public.save_calendar_event(null, 'holiday', 'republic day (NATIONAL)', '2027-01-26') $$,
  '23505', null, 'the same thing on the same day is refused, whatever the letter case');
select throws_ok($$ select public.save_calendar_event(null, 'party', 'Party', '2027-02-01') $$,
  '22023', null, 'an unknown kind is refused');
select throws_ok($$ select public.save_calendar_event(null, 'event', 'Backwards', '2027-02-02', '2027-02-01') $$,
  '22023', null, 'an end before the start is refused');
select throws_ok($$ select public.save_calendar_event(null, 'event', 'Forever', '2027-02-02', '2029-02-01') $$,
  '22023', null, 'more than a year is refused');
select throws_ok($$ select public.save_calendar_event(null, 'leave', 'x', '2027-02-03') $$,
  '22023', null, 'leave needs a person');
select throws_ok(
  $$ select public.save_calendar_event(null, 'leave', 'x', '2027-02-03', null, false, true, '00000000-0000-4000-8000-0000000010d1') $$,
  '22023', null, 'leave for someone who cannot sign in is refused');
select throws_ok(
  $$ select public.save_calendar_event(null, 'event', 'Mine', '2027-02-04', null, false, true, '00000000-0000-4000-8000-0000000010c1') $$,
  '22023', null, 'only leave belongs to a person');
select throws_ok($$ select public.save_calendar_event(null, 'event', 'Half', '2027-02-05', null, true) $$,
  '22023', null, 'only a holiday or closure can be a half day');
select throws_ok($$ select public.save_calendar_event(null, 'event', '   ', '2027-02-06') $$,
  '22023', null, 'a blank name is refused');
select throws_ok($$ select public.save_calendar_event(null, 'event', 'Long note', '2027-02-07', null, false, true, null, repeat('x', 501)) $$,
  '22023', null, 'a note over 500 characters is refused');
select throws_ok($$ select public.save_calendar_event(gen_random_uuid(), 'event', 'Ghost', '2027-02-08') $$,
  'P0002', null, 'changing an entry that is not there is reported');
select throws_ok($$ select public.delete_calendar_event(gen_random_uuid()) $$,
  'P0002', null, 'deleting an entry that is not there is reported');

-- ── What the calendar returns ────────────────────────────────────────────────
create temp table tc_cal (who text primary key, cal jsonb);
grant all on tc_cal to authenticated;
insert into tc_cal select 'admin', public.get_calendar('2027-01-01', '2027-01-31');

select is(jsonb_array_length((select cal -> 'events' from tc_cal where who = 'admin')), 5,
  'the month holds the five entries added above');
select is((select cal -> 'weeklyOff' -> 0 ->> 'weekday' from tc_cal where who = 'admin'), '7',
  'Sunday is the weekly off to start with');
select is((select e ->> 'note' from tc_cal c, jsonb_array_elements(c.cal -> 'events') e
            where c.who = 'admin' and e ->> 'kind' = 'leave'), 'family function',
  'a manager reads a leave note');
select is((select count(*)::int from tc_cal c, jsonb_array_elements(c.cal -> 'batches') b
            where c.who = 'admin' and b ->> 'kind' = 'start'), 2,
  'both batches that start on 4 January are listed');
select is((select count(*)::int from jsonb_array_elements(public.get_calendar('2027-02-01', '2027-02-28') -> 'batches') b
            where b ->> 'kind' = 'end' and b ->> 'date' = '2027-02-04'), 2,
  'and both end on 4 February');
select is((select cal -> 'leave' -> 0 ->> 'personName' from tc_cal where who = 'admin'), 'TC Staff',
  'leave marked in Daily updates is listed with the person');
select is((select position('secret' in cal::text) from tc_cal where who = 'admin'), 0,
  'what a person wrote in Daily updates never reaches the calendar');
select throws_ok($$ select public.get_calendar('2026-01-01', '2027-12-31') $$,
  '22023', null, 'more than 400 days at a time is refused');

-- ── A moderator changes the calendar too ─────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010b1","role":"authenticated"}', true);
select lives_ok(
  $$ select public.delete_calendar_event((public.save_calendar_event(null, 'event', 'Moderator event', '2027-02-09') ->> 'id')::uuid) $$,
  'a moderator adds and removes an entry');

-- ── Staff read, but never change ─────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010c1","role":"authenticated"}', true);
select throws_ok($$ select public.save_calendar_event(null, 'event', 'Staff event', '2027-02-10') $$,
  '42501', null, 'staff cannot add an entry');
select throws_ok($$ select public.delete_calendar_event((select id from tc_ids where name = 'event')) $$,
  '42501', null, 'staff cannot remove an entry');
insert into tc_cal select 'self', public.get_calendar('2027-01-01', '2027-01-31');
select is((select e ->> 'note' from tc_cal c, jsonb_array_elements(c.cal -> 'events') e
            where c.who = 'self' and e ->> 'kind' = 'leave'), 'family function',
  'a person reads the note on their own leave');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010c2","role":"authenticated"}', true);
insert into tc_cal select 'other', public.get_calendar('2027-01-01', '2027-01-31');
select is(jsonb_array_length((select cal -> 'events' from tc_cal where who = 'other')), 5,
  'staff see every holiday, closure, leave and event');
select is((select e ->> 'note' from tc_cal c, jsonb_array_elements(c.cal -> 'events') e
            where c.who = 'other' and e ->> 'kind' = 'leave'), '',
  'but not the note on someone else''s leave');
select is((select e ->> 'personName' from tc_cal c, jsonb_array_elements(c.cal -> 'events') e
            where c.who = 'other' and e ->> 'kind' = 'leave'), 'TC Staff',
  'they do see who is away');
select is((select count(*)::int from tc_cal c, jsonb_array_elements(c.cal -> 'batches') b
            where c.who = 'other' and b ->> 'kind' = 'start'), 1,
  'a staff member limited to their courses sees only those batches');

-- ── Nobody else gets in ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010d1","role":"authenticated"}', true);
select throws_ok($$ select public.get_calendar('2027-01-01', '2027-01-31') $$,
  '42501', null, 'a pending account cannot read the calendar');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010a1","role":"authenticated"}', true);
select throws_ok($$ select count(*) from public.calendar_events $$,
  '42501', null, 'not even an admin reads the table directly');
select throws_ok($$ insert into public.calendar_events (kind, title, start_date, end_date) values ('event', 'Sneaky', '2027-03-01', '2027-03-01') $$,
  '42501', null, 'nor writes it directly');
select throws_ok($$ select count(*) from public.calendar_weekly_off $$,
  '42501', null, 'the weekly off is read through the calendar only');

reset role;
set local role anon;
select throws_ok($$ select public.get_calendar('2027-01-01', '2027-01-31') $$,
  '42501', null, 'someone who is not signed in cannot call it');
reset role;

-- ── Removing ─────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000010a1","role":"authenticated"}', true);
select lives_ok($$ select public.delete_calendar_event((select id from tc_ids where name = 'event')) $$,
  'an admin removes an entry');
reset role;
select is((select count(*)::int from public.calendar_events where id = (select id from tc_ids where name = 'event')), 0,
  'it is gone');

select * from finish();
rollback;
