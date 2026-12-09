-- Regression tests for 20261219120000_batch_end_date.
begin;
select plan(18);

select has_column('public', 'students', 'batch_end_date', 'students have a batch end date');

-- ── Reading a course length ───────────────────────────────────────────────
select is(public.batch_end_for('2026-12-21', '3 Months'), date '2027-03-21', 'months count by the calendar');
select is(public.batch_end_for('2026-11-30', '3 Months'), date '2027-02-28', 'a short month ends on its last day');
select is(public.batch_end_for('2026-12-01', '12 weeks'), date '2027-02-23', 'weeks are seven days');
select is(public.batch_end_for('2026-12-01', '1.5 Months'), date '2027-01-16', 'a part month counts 30-day units');
select is(public.batch_end_for('2026-12-01', 'Self paced'), null::date, 'an unreadable length gives no end date');

-- ── Students follow their start date and course ───────────────────────────
insert into public.courses (id, name, fee, duration) values ('be-a', 'BE Course A', 100000, '3 Months');
insert into public.students (name, phone, course, batch, batch_start_date, total, paid, status)
values ('BE Student', '9000000701', 'BE Course A', 'B1', '2026-12-21', 100000, 0, 'Pending');

select is((select batch_end_date from public.students where name = 'BE Student'), date '2027-03-21',
  'a new student gets an end date from the course length');

update public.students set batch_start_date = '2027-01-05' where name = 'BE Student';
select is((select batch_end_date from public.students where name = 'BE Student'), date '2027-04-05',
  'moving the start date moves the end date');

update public.students set batch_end_date = '2027-06-01' where name = 'BE Student';
select is((select batch_end_manual from public.students where name = 'BE Student'), true,
  'a date typed in by hand is kept as theirs');

update public.courses set duration = '6 Months' where id = 'be-a';
select is((select batch_end_date from public.students where name = 'BE Student'), date '2027-06-01',
  'a course length change leaves a hand-set date alone');

update public.students set batch_end_date = null where name = 'BE Student';
select is((select batch_end_date from public.students where name = 'BE Student'), date '2027-07-05',
  'clearing the date returns to the course length');

update public.courses set duration = '4 Months' where id = 'be-a';
select is((select batch_end_date from public.students where name = 'BE Student'), date '2027-05-05',
  'an automatic date follows a course length change');

select throws_ok($$ update public.students set batch_end_date = '2020-01-01' where name = 'BE Student' $$,
  '23514', null, 'an end date before the start is rejected');

-- ── Enrolment with a custom end date ──────────────────────────────────────
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000000e1', 'be-admin@example.test', '{"role":"admin"}', '{"full_name":"BE Admin"}', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);

select is(
  (public.create_student_with_payment(
    '{"name":"BE Custom","phone":"9000000702","course":"BE Course A","batch":"B1","total":"100000","batch_start_date":"2026-12-21","batch_end_date":"2027-01-10"}'::jsonb,
    0, current_date, 'be-code-0001')->'student'->>'batch_end_date'),
  '2027-01-10',
  'a custom end date at enrolment is kept');
select is(
  (public.create_student_with_payment(
    '{"name":"BE Auto","phone":"9000000703","course":"BE Course A","batch":"B1","total":"100000","batch_start_date":"2026-12-21"}'::jsonb,
    0, current_date, 'be-code-0002')->'student'->>'batch_end_date'),
  '2027-04-21',
  'without one the end date follows the course length');
reset role;
select is((select batch_end_manual from public.students where name = 'BE Custom'), true, 'the custom date counts as set by hand');
select is((select batch_end_manual from public.students where name = 'BE Auto'), false, 'the automatic date stays automatic');

select * from finish();
rollback;
