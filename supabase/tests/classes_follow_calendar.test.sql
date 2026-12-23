-- Tests for 20270102120000_classes_follow_calendar: batch end dates and attendance follow the days classes are closed.
-- Batch dates sit in 2090 and 2020 so these tests do not depend on today's date (the end dates that can still move are
-- the ones that have not ended; the ended one is far in the past).
begin;
select plan(52);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000013a1', 'cf-admin@example.test', '{"role":"admin"}', '{"full_name":"CF Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000013b1', 'cf-mod@example.test', '{"role":"moderator"}', '{"full_name":"CF Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000013c1', 'cf-staff@example.test', '{"role":"staff"}', '{"full_name":"CF Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000013d1', 'cf-pending@example.test', '{}', '{"full_name":"CF Pending"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, duration)
values ('cf-a', 'CF Course', 100000, '3 Months'), ('cf-s', 'CF Short Course', 100000, '1 Month');

-- 2 Jan 2090 is a Monday. Three months after it is Sunday 2 Apr; Monday-to-Friday classes end on Friday 31 Mar.
insert into public.students (name, phone, course, batch, batch_start_date, total, paid, status)
values
  ('CF Auto', '9000001301', 'CF Course', 'B1', '2090-01-02', 100000, 0, 'Pending'),
  ('CF Ended', '9000001302', 'CF Short Course', 'B1', '2020-01-06', 100000, 0, 'Pending');
insert into public.students (name, phone, course, batch, batch_start_date, batch_end_date, total, paid, status)
values ('CF Manual', '9000001303', 'CF Course', 'B1', '2090-01-02', '2090-04-02', 100000, 0, 'Pending');
insert into public.students (name, phone, course, batch, batch_start_date, class_days, total, paid, status)
values ('CF Six', '9000001304', 'CF Course', 'B1', '2090-01-02', array[1,2,3,4,5,6]::smallint[], 100000, 0, 'Pending');

select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-31',
  'with nothing closed, the end date is the last class day (Friday)');
select is((select batch_end_date from public.students where name = 'CF Six'), date '2090-04-01',
  'a Saturday batch ends on the Saturday');
select is((select batch_end_date from public.students where name = 'CF Ended'), date '2020-02-06',
  'the ended batch has its end date');

-- ── A closing holiday moves the automatic end date earlier ───────────────────
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('holiday', 'CF Founders Day', '2090-03-31', '2090-03-31', false, true);

select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-30',
  'a holiday on the last class day moves the end date to the day before (Thursday)');
select is((select batch_end_manual from public.students where name = 'CF Auto'), false,
  'the moved date is still automatic');
select is((select batch_end_date from public.students where name = 'CF Manual'), date '2090-04-02',
  'a date set by hand is left exactly as it was');
select is((select batch_end_date from public.students where name = 'CF Six'), date '2090-04-01',
  'a batch that does not end on the holiday is left alone');
select is((select e.batch_end_date from public.enrolments e join public.students s on s.id = e.student_id where s.name = 'CF Auto'),
  date '2090-03-30', 'the enrolment follows the student');

insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('holiday', 'CF Old Holiday', '2020-02-06', '2020-02-06', false, true);
select is((select batch_end_date from public.students where name = 'CF Ended'), date '2020-02-06',
  'a batch that has already ended is not touched');

-- A holiday that does not close classes changes nothing.
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('holiday', 'CF Staff Only Holiday', '2090-03-30', '2090-03-30', false, false);
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-30',
  'a holiday that leaves classes running does not move an end date');

-- ── Moving or removing the entry works the dates out again ───────────────────
update public.calendar_events set start_date = '2090-03-29' where title = 'CF Founders Day';
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-28',
  'a closure of Wed to Fri moves the end date back to Tuesday');

update public.calendar_events set closes_classes = false where title = 'CF Founders Day';
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-31',
  'when the entry no longer closes classes, the date goes back to the last class day');

update public.calendar_events set closes_classes = true where title = 'CF Founders Day';
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-28', 'closing classes again moves it again');

delete from public.calendar_events where title = 'CF Founders Day';
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-31',
  'removing the entry gives the date back');

-- A closure across a weekend: the date walks back through the closed days and the weekend.
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('closed', 'CF Renovation', '2090-03-30', '2090-04-03', false, true);
select is((select batch_end_date from public.students where name = 'CF Auto'), date '2090-03-29',
  'a closure over the weekend moves a Friday end to the Wednesday before it');
select is((select batch_end_date from public.students where name = 'CF Six'), date '2090-03-29',
  'a Saturday batch moves back as far');
select is((select batch_end_date from public.students where name = 'CF Manual'), date '2090-04-02',
  'the hand-set date is still where it was typed');

-- The audit log records the move (the students table is audited like any other change).
select ok(exists (select 1 from public.audit_log where table_name = 'students' and action = 'update'
                   and record_id::text = (select id::text from public.students where name = 'CF Auto')),
  'the move is in the audit log');

-- Clearing a hand-set date puts it back on the rule, closures included.
update public.students set batch_end_date = null where name = 'CF Manual';
select is((select batch_end_date from public.students where name = 'CF Manual'), date '2090-03-29',
  'clearing a hand-set date works it out with the closures');
select is((select batch_end_manual from public.students where name = 'CF Manual'), false, 'and it is automatic again');

-- ── The end date function ────────────────────────────────────────────────────
select is(public.batch_end_for('2090-01-02', '3 Months'), date '2090-03-29',
  'with no class days, a closed day is still skipped (and the weekend is not)');
select is(public.batch_end_for('2090-01-02', '3 Months', array[1,2,3,4,5,6,7]::smallint[]), date '2090-03-29',
  'every weekday a class day: only the closures move the date');
delete from public.calendar_events where title = 'CF Renovation';
select is(public.batch_end_for('2090-01-02', '3 Months'), date '2090-04-02', 'with nothing closed, the calendar end stands');

-- Never before the start, however long the closure.
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('closed', 'CF Long closure', '2095-06-01', '2095-07-31', false, true);
select is(public.batch_end_for('2095-06-01', '1 Month'), date '2095-06-01', 'an end date never moves before the start of the batch');
delete from public.calendar_events where title = 'CF Long closure';
select is(public.batch_end_for('2090-01-02', 'Self paced'), null::date, 'an unreadable course length still gives no date');

select ok(not has_function_privilege('authenticated', 'public.batch_end_for(date, text, smallint[])', 'EXECUTE'),
  'signed-in users cannot call the end date function (it reads the calendar)');
select ok(not has_function_privilege('authenticated', 'public.classes_closed_on(date)', 'EXECUTE'),
  'signed-in users cannot call classes_closed_on directly');
select ok(not has_function_privilege('authenticated', 'public.refresh_automatic_batch_ends()', 'EXECUTE'),
  'signed-in users cannot trigger a recalculation');
select ok(has_function_privilege('service_role', 'public.classes_closed_on(date)', 'EXECUTE'),
  'the service role can call classes_closed_on');

-- ── What the app reads ───────────────────────────────────────────────────────
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values
  ('holiday', 'CF Pongal', '2027-01-14', '2027-01-15', false, true),
  ('closed', 'CF Water cut', '2027-02-02', '2027-02-02', false, true),
  ('holiday', 'CF Early close', '2027-02-03', '2027-02-03', true, false),
  ('holiday', 'CF Staff only', '2027-02-04', '2027-02-04', false, false),
  ('event', 'CF Workshop', '2027-02-05', '2027-02-05', false, false);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013c1","role":"authenticated"}', true);

select is((select jsonb_array_length(public.get_class_closures('2027-01-01', '2027-02-28'))), 3,
  'three days are closed to classes: both days of the holiday and the closure');
select is(
  (select r->>'title' from jsonb_array_elements(public.get_class_closures('2027-01-01', '2027-02-28')) r where r->>'date' = '2027-01-15'),
  'CF Pongal', 'each closed day carries the name of its entry');
select is(
  (select count(*)::int from jsonb_array_elements(public.get_class_closures('2027-01-01', '2027-02-28')) r
    where r->>'date' in ('2027-02-03', '2027-02-04', '2027-02-05')),
  0, 'a half day, a holiday that leaves classes running and an event are not listed');
select is(public.get_class_closures('2030-01-01', '2030-01-31'), '[]'::jsonb, 'a range with nothing closed is an empty list');
select throws_ok($$ select public.get_class_closures('2027-01-31', '2027-01-01') $$, '22023', null, 'a range that ends before it starts is refused');
select throws_ok($$ select public.get_class_closures('2020-01-01', '2026-01-01') $$, '22023', null, 'more than 2000 days is refused');
select lives_ok($$ select public.get_class_closures('2027-01-01', '2032-06-01') $$, 'about five years is allowed');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013d1","role":"authenticated"}', true);
select throws_ok($$ select public.get_class_closures('2027-01-01', '2027-01-31') $$, '42501', null,
  'someone who is not on the team cannot read the closed days');
reset role;
select ok(not has_function_privilege('anon', 'public.get_class_closures(date, date)', 'EXECUTE'), 'anonymous callers cannot read them either');

-- ── Attendance on a closed day ───────────────────────────────────────────────
-- 2 and 3 March 2020 are a Monday and a Tuesday.
insert into public.students (name, phone, course, batch, batch_start_date, total, paid, status)
values ('CF Marked', '9000001305', 'CF Course', 'B1', '2020-01-06', 100000, 0, 'Pending');
insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes)
values ('holiday', 'CF March holiday', '2020-03-02', '2020-03-02', false, true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013c1","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-02', 'Present', '00000000-0000-4000-8000-0000000013c1' from public.students where name = 'CF Marked' $$,
  '22023', null, 'staff cannot mark a new student on a day classes are closed');
select lives_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-03', 'Present', '00000000-0000-4000-8000-0000000013c1' from public.students where name = 'CF Marked' $$,
  'staff mark the next day as usual');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013b1","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-02', 'Present', '00000000-0000-4000-8000-0000000013b1' from public.students where name = 'CF Marked' $$,
  '22023', null, 'a moderator cannot either: only an admin marks on a closed day');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013a1","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-02', 'Present', '00000000-0000-4000-8000-0000000013a1' from public.students where name = 'CF Marked' $$,
  'an admin can mark a make-up class on a closed day');

-- A mark that is already there can still be changed (the app saves with an upsert, which runs the insert trigger).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013c1","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-02', 'Absent', '00000000-0000-4000-8000-0000000013c1' from public.students where name = 'CF Marked'
     on conflict (student_id, course_id, session_date) do update set status = excluded.status, marked_by = excluded.marked_by $$,
  'changing an existing mark on a closed day is not blocked');
select is((select a.status from public.attendance a join public.students s on s.id = a.student_id
            where s.name = 'CF Marked' and a.session_date = '2020-03-02'), 'Absent', 'and the change is saved');
select lives_ok(
  $$ delete from public.attendance a using public.students s
      where s.id = a.student_id and s.name = 'CF Marked' and a.session_date = '2020-03-02' $$,
  'an existing mark on a closed day can be cleared');

reset role;
-- Nobody signed in (a script, a backfill) is not held to it.
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status)
     select id, 'cf-a', '2020-03-02', 'Present' from public.students where name = 'CF Marked' $$,
  'a script with no signed-in user can still write a mark');
delete from public.attendance a using public.students s where s.id = a.student_id and s.name = 'CF Marked' and a.session_date = '2020-03-02';

-- The closed day is open again once the entry is removed.
delete from public.calendar_events where title = 'CF March holiday';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013c1","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
     select id, 'cf-a', '2020-03-02', 'Present', '00000000-0000-4000-8000-0000000013c1' from public.students where name = 'CF Marked' $$,
  'once the holiday is removed staff can mark that day');
reset role;

-- The sessions that were marked are what the percentage counts: an unmarked closed day never counted.
select is((select sessions from public.attendance_summary where register_id = (select register_id from public.students where name = 'CF Marked')),
  2, 'the summary counts the two sessions that were marked, not the closed day');

-- ── The whole path, as a moderator saving through the calendar function ──────
-- 5 Jun 2090 is a Monday; one month later is Wednesday 5 Jul.
insert into public.students (name, phone, course, batch, batch_start_date, total, paid, status)
values ('CF Rpc', '9000001306', 'CF Short Course', 'B1', '2090-06-05', 100000, 0, 'Pending');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000013b1","role":"authenticated"}', true);
select lives_ok($$ select public.save_calendar_event(null, 'holiday', 'CF RPC holiday', '2090-07-05') $$,
  'a moderator adds a holiday that closes classes');
reset role;
select is((select batch_end_date from public.students where name = 'CF Rpc'), date '2090-07-04',
  'and the automatic end date of a batch ending that day moves to the day before');

create temp table cf_ids as select id from public.calendar_events where title = 'CF RPC holiday';
grant select on cf_ids to authenticated;
set local role authenticated;
select lives_ok($$ select public.delete_calendar_event((select id from cf_ids)) $$, 'a moderator removes it');
reset role;
select is((select batch_end_date from public.students where name = 'CF Rpc'), date '2090-07-05',
  'and the end date comes back');

select * from finish();
rollback;
