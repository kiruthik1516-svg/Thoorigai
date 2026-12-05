-- Regression tests for 20261209120000_staff_course_scope: staff see every course unless limited to their assigned ones.
begin;
select plan(18);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000004a1', 'cs-admin@example.test', '{"role":"admin"}', '{"full_name":"CS Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000004b1', 'cs-mod@example.test', '{"role":"moderator"}', '{"full_name":"CS Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000004b2', 'cs-mod2@example.test', '{"role":"moderator"}', '{"full_name":"CS Mod Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000004c1', 'cs-all@example.test', '{"role":"staff"}', '{"full_name":"CS Everyone"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000004c2', 'cs-guest@example.test', '{"role":"staff"}', '{"full_name":"CS Guest Trainer"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee) values ('cs-a', 'CS Course A', 100000), ('cs-b', 'CS Course B', 100000);
insert into public.course_trainers (course_id, trainer_id) values ('cs-a', '00000000-0000-4000-8000-0000000004c2');
insert into public.students (name, phone, course, batch, total, paid)
values ('CS Student A', '9000000501', 'CS Course A', 'B1', 100000, 0),
       ('CS Student B', '9000000502', 'cs course b', 'B1', 100000, 0);

select is((select course_scope from public.profiles where id = '00000000-0000-4000-8000-0000000004c1'), 'all',
  'a new staff account sees every course');

-- ── Staff with the default scope ─────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004c1","role":"authenticated"}', true);
select is((select count(*)::int from public.students where name like 'CS Student%'), 2,
  'staff see students in every course, assigned or not');
select is((select count(*)::int from public.courses where id like 'cs-%'), 2, 'staff see every course');
select ok(public.can_access_course('cs-b') and public.can_access_course_name('CS COURSE B '),
  'course access checks pass for any course, by id or name');
select lives_ok($$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
  select id, 'cs-b', current_date, 'Present', '00000000-0000-4000-8000-0000000004c1' from public.students where name = 'CS Student B' $$,
  'staff mark attendance in a course they are not assigned to');
select throws_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004c1', 'all') $$,
  '42501', null, 'staff cannot change course access, not even their own');
select throws_ok($$ update public.profiles set course_scope = 'all' where id = '00000000-0000-4000-8000-0000000004c2' $$,
  '42501', null, 'staff cannot write the column directly');

-- ── A moderator limits a guest trainer ───────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004b1","role":"authenticated"}', true);
select lives_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004c2', 'assigned') $$,
  'a moderator limits a staff member to their assigned courses');
select throws_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004b2', 'assigned') $$,
  '42501', null, 'a moderator cannot change another moderator');
select throws_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004c2', 'some') $$,
  '22023', null, 'only all or assigned are accepted');
select throws_ok($$ select public.admin_set_course_scope(gen_random_uuid(), 'all') $$,
  'P0002', null, 'an unknown account is reported');

-- ── The limited trainer ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004c2","role":"authenticated"}', true);
select results_eq($$ select name from public.students where name like 'CS Student%' $$,
  $$ values ('CS Student A'::text) $$, 'a limited trainer sees only students in their assigned course');
select is(public.can_access_course('cs-b'), false, 'a limited trainer has no access to other courses');
select throws_ok($$ insert into public.attendance (student_id, course_id, session_date, status, marked_by)
  values (gen_random_uuid(), 'cs-b', current_date, 'Present', '00000000-0000-4000-8000-0000000004c2') $$,
  '42501', null, 'a limited trainer cannot mark attendance in another course');

-- ── An admin opens it back up ────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004a1","role":"authenticated"}', true);
select lives_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004c2', 'all') $$,
  'an admin gives a trainer every course again');
select lives_ok($$ select public.admin_set_course_scope('00000000-0000-4000-8000-0000000004b2', 'assigned') $$,
  'admins may set it on any account (it only matters for staff)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004b2","role":"authenticated"}', true);
select is((select count(*)::int from public.students where name like 'CS Student%'), 2,
  'moderators see every course whatever their scope says');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004c2","role":"authenticated"}', true);
select is((select count(*)::int from public.students where name like 'CS Student%'), 2,
  'once opened up, the trainer sees every course');
reset role;

select * from finish();
rollback;
