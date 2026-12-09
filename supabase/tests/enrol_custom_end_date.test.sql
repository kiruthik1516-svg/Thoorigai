-- Regression tests for 20261220120000_enrol_custom_end_date.
begin;
select plan(6);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000000e1', 'ce-admin@example.test', '{"role":"admin"}', '{"full_name":"CE Admin"}', 'authenticated', 'authenticated');
insert into public.courses (id, name, fee, duration) values ('ce-a', 'CE Course A', 100000, '3 Months');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);

select is(
  (public.create_student_with_payment(
    '{"name":"CE Custom","phone":"9000000801","course":"CE Course A","batch":"B1","total":"100000","batch_start_date":"2026-12-21","batch_end_date":"2027-01-10"}'::jsonb,
    0, current_date, 'ce-code-0001')->'student'->>'batch_end_date'),
  '2027-01-10',
  'a custom end date at enrolment is kept');
select is(
  (public.create_student_with_payment(
    '{"name":"CE Auto","phone":"9000000802","course":"CE Course A","batch":"B1","total":"100000","batch_start_date":"2026-12-21"}'::jsonb,
    0, current_date, 'ce-code-0002')->'student'->>'batch_end_date'),
  '2027-03-19',
  'without one the end date follows the course length (a Sunday rolls back to Friday)');
select is(
  (public.create_student_with_payment(
    '{"name":"CE Sat","phone":"9000000803","course":"CE Course A","batch":"B1","total":"100000","batch_start_date":"2026-12-21","class_days":[1,2,3,4,5,6]}'::jsonb,
    0, current_date, 'ce-code-0003')->'student'->>'batch_end_date'),
  '2027-03-20',
  'a Saturday class ends on Saturday');
reset role;

select is((select class_days from public.students where name = 'CE Sat'), array[1,2,3,4,5,6]::smallint[], 'the class days are saved');

select is((select batch_end_manual from public.students where name = 'CE Custom'), true, 'the custom date counts as set by hand');
select is((select batch_end_manual from public.students where name = 'CE Auto'), false, 'the automatic date stays automatic');

select * from finish();
rollback;
