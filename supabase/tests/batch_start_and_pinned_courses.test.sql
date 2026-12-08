-- Regression tests for 20261218120000_batch_start_and_pinned_courses.
begin;
select plan(13);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000000b1', 'bp-admin@example.test', '{"role":"admin"}', '{"full_name":"BP Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b2', 'bp-staff@example.test', '{"role":"staff"}', '{"full_name":"BP Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b3', 'bp-other@example.test', '{"role":"staff"}', '{"full_name":"BP Other"}', 'authenticated', 'authenticated');

update public.profiles set course_scope = 'assigned'
 where id in ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b3');

insert into public.courses (id, name, fee) values ('bp-a', 'BP Course A', 100000), ('bp-b', 'BP Course B', 100000);
insert into public.course_trainers (course_id, trainer_id) values ('bp-a', '00000000-0000-4000-8000-0000000000b2');

select has_column('public', 'students', 'batch_start_date', 'students have a batch start date');

-- ── Admin enrols students ─────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);

select is(
  (public.create_student_with_payment(
    '{"name":"BP Default","phone":"9000000501","course":"BP Course A","batch":"B1","total":"100000"}'::jsonb,
    0, current_date, 'bp-code-0001')->'student'->>'batch_start_date'),
  public.india_today()::text,
  'a student enrolled without a start date starts today');
select is(
  (public.create_student_with_payment(
    '{"name":"BP Dated","phone":"9000000502","course":"BP Course A","batch":"B1","total":"100000","batch_start_date":"2026-07-01"}'::jsonb,
    0, current_date, 'bp-code-0002')->'student'->>'batch_start_date'),
  '2026-07-01',
  'the start date from the form is kept');
select lives_ok($$ update public.students set batch_start_date = '2026-08-15' where name = 'BP Dated' $$,
  'an admin can change the batch start date');
select throws_ok($$ update public.students set batch_start_date = '2006-08-15' where name = 'BP Dated' $$,
  '23514', null, 'a start date before 2020 is rejected');

-- ── Pinned courses ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
select lives_ok($$ insert into public.user_pinned_courses (user_id, course_id)
  values ('00000000-0000-4000-8000-0000000000b2', 'bp-a') $$, 'staff pin a course they can open');
select throws_ok($$ insert into public.user_pinned_courses (user_id, course_id)
  values ('00000000-0000-4000-8000-0000000000b2', 'bp-b') $$,
  '42501', null, 'staff cannot pin a course they cannot open');
select throws_ok($$ insert into public.user_pinned_courses (user_id, course_id)
  values ('00000000-0000-4000-8000-0000000000b3', 'bp-a') $$,
  '42501', null, 'staff cannot pin on someone else''s behalf');
select is((select count(*)::int from public.user_pinned_courses), 1, 'staff see their own pin');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}', true);
select is((select count(*)::int from public.user_pinned_courses), 0, 'another person sees no one else''s pins');
delete from public.user_pinned_courses;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.user_pinned_courses), 1, 'another person cannot unpin someone else''s course');
select lives_ok($$ delete from public.user_pinned_courses where course_id = 'bp-a' $$, 'staff unpin their own course');
select is((select count(*)::int from public.user_pinned_courses), 0, 'the pin is gone');
reset role;

select * from finish();
rollback;
