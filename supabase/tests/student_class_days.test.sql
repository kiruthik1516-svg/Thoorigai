-- Regression tests for 20261221120000_student_class_days.
begin;
select plan(13);

select has_column('public', 'students', 'class_days', 'students have class days');

-- ── The end date lands on a class day ─────────────────────────────────────
select is(public.batch_end_for('2026-12-21', '3 Months'), date '2027-03-21', 'without class days the calendar end stands');
select is(public.batch_end_for('2026-12-21', '3 Months', array[1,2,3,4,5]::smallint[]), date '2027-03-19',
  'a Sunday end rolls back to Friday on a Monday-to-Friday course');
select is(public.batch_end_for('2026-12-21', '3 Months', array[1,2,3,4,5,6]::smallint[]), date '2027-03-20',
  'a Saturday class keeps Saturday');
select is(public.batch_end_for('2026-12-21', '3 Months', array[1,2,3,4,5,6,7]::smallint[]), date '2027-03-21',
  'every day counts when all seven are class days');
select is(public.batch_end_for('2026-12-19', '1 week', array[1,2,3,4,5]::smallint[]), date '2026-12-25',
  'a Saturday end rolls back one day');
select is(public.batch_end_for('2026-12-26', '1 week', array[1,2,3,4,5]::smallint[]), date '2027-01-01',
  'a weekday end is left alone');

-- ── Students ──────────────────────────────────────────────────────────────
insert into public.courses (id, name, fee, duration) values ('cd-a', 'CD Course A', 100000, '3 Months');
insert into public.students (name, phone, course, batch, batch_start_date, total, paid, status)
values ('CD Student', '9000000901', 'CD Course A', 'B1', '2026-12-21', 100000, 0, 'Pending');

select is((select class_days from public.students where name = 'CD Student'), array[1,2,3,4,5]::smallint[],
  'a new student attends Monday to Friday');
select is((select batch_end_date from public.students where name = 'CD Student'), date '2027-03-19',
  'their automatic end date is a Friday');

update public.students set class_days = array[1,2,3,4,5,6]::smallint[] where name = 'CD Student';
select is((select batch_end_date from public.students where name = 'CD Student'), date '2027-03-20',
  'adding Saturday moves an automatic end date');

update public.students set batch_end_date = '2027-03-21' where name = 'CD Student';
update public.students set class_days = array[1,2,3,4,5]::smallint[] where name = 'CD Student';
select is((select batch_end_date from public.students where name = 'CD Student'), date '2027-03-21',
  'class days leave a hand-set end date alone');

select throws_ok($$ update public.students set class_days = array[8]::smallint[] where name = 'CD Student' $$,
  '23514', null, 'a weekday number outside 1-7 is rejected');
select throws_ok($$ update public.students set class_days = array[]::smallint[] where name = 'CD Student' $$,
  '23514', null, 'a student needs at least one class day');

select * from finish();
rollback;
