-- Regression tests for 20261215120000_certificate_course_lock.
begin;
select plan(14);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000008a1', 'cl-admin@example.test', '{"role":"admin"}', '{"full_name":"CL Admin"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, gst_inclusive)
values ('cl-a', 'CL Course A', 100000, true), ('cl-b', 'CL Course B', 150000, true);
insert into public.students (name, phone, course, batch, total, paid)
values ('CL Certified', '9000000901', 'CL Course A', 'B1', 100000, 0);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select lives_ok($$ select public.record_payment_idempotent('cl-pay-1', repeat('3', 64),
  (select register_id from public.students where name = 'CL Certified'), 100000, 'UPI', current_date, null, null, null, 'cl-code-0001') $$,
  'the student pays in full');

-- ── Issue date floor ─────────────────────────────────────────────────────────
select throws_ok($$ select public.issue_certificate((select register_id from public.students where name = 'CL Certified'),
  date '2006-04-12', null, null, array[]::text[], null, null, null, 'cl-code-0002') $$,
  '23514', null, 'a certificate cannot be dated before 2020');
select lives_ok($$ select public.issue_certificate((select register_id from public.students where name = 'CL Certified'),
  current_date, null, null, array[]::text[], null, null, null, 'cl-code-0003') $$, 'a certificate dated today is issued');

-- ── A certificate locks course and fee ───────────────────────────────────────
select throws_ok($$ update public.students set course = 'CL Course B' where name = 'CL Certified' $$,
  'P0001', null, 'the course cannot change while the student holds a certificate');
select throws_ok($$ update public.students set course = 'CL Course B', total = 150000 where name = 'CL Certified' $$,
  'P0001', null, 'not even when the admin sets the fee in the same edit');
select throws_ok($$ update public.students set total = 120000 where name = 'CL Certified' $$,
  'P0001', null, 'the fee cannot change while the student holds a certificate');
select lives_ok($$ update public.students set course = 'cl course a ', batch = 'B2' where name = 'CL Certified' $$,
  'respelling the same course and other edits still work');

-- Renaming the course is not a move.
select lives_ok($$ update public.courses set name = 'CL Course A Renamed' where id = 'cl-a' $$,
  'an admin can rename the certified student''s course');
reset role;
select results_eq($$ select course, total, batch from public.students where name = 'CL Certified' $$,
  $$ values ('CL Course A Renamed'::text, 100000::bigint, 'B2'::text) $$, 'the student follows the rename and keeps the fee');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select lives_ok($$ select public.admin_revoke_certificate(
  (select c.id from public.certificates c join public.students s on s.id = c.student_id where s.name = 'CL Certified'), 'Moving course') $$,
  'the admin revokes the certificate');
select lives_ok($$ update public.students set course = 'CL Course B' where name = 'CL Certified' $$,
  'then the student can move course');
reset role;
select is((select total from public.students where name = 'CL Certified'), 150000::bigint, 'and the fee follows the new course');

-- ── Course materials bucket ──────────────────────────────────────────────────
select is((select allowed_mime_types from storage.buckets where id = 'course-materials'),
  array['application/pdf', 'image/png', 'image/jpeg'], 'course materials accept only PDF, PNG and JPEG');

-- ── A disabled admin is not an admin ─────────────────────────────────────────
update public.profiles set disabled_at = now() where id = '00000000-0000-4000-8000-0000000008a1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select is(public.is_current_user_admin(), false, 'a disabled account fails the admin check');
reset role;

select * from finish();
rollback;
