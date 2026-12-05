-- Regression tests for 20261216120000_direct_write_lockdown.
begin;
select plan(16);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000009a1', 'dw-admin@example.test', '{"role":"admin"}', '{"full_name":"DW Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009b1', 'dw-mod@example.test', '{"role":"moderator"}', '{"full_name":"DW Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009c1', 'dw-staff@example.test', '{"role":"staff"}', '{"full_name":"DW Staff"}', 'authenticated', 'authenticated');
-- Supabase grants new public tables to authenticated by default; a bare Postgres does not.
grant select, insert, update, delete on public.invite_codes to authenticated;

insert into public.courses (id, name, fee, gst_inclusive) values ('dw-a', 'DW Course A', 100000, true), ('dw-b', 'DW Course B', 100000, true);
insert into public.students (name, phone, course, batch, total, paid)
values ('DW Unpaid', '9000000951', 'DW Course A', 'B1', 100000, 0);
-- The staff member is limited to course A.
update public.profiles set course_scope = 'assigned' where id = '00000000-0000-4000-8000-0000000009c1';
insert into public.course_trainers (course_id, trainer_id) values ('dw-a', '00000000-0000-4000-8000-0000000009c1');

-- ── Certificates and verification codes ──────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009b1","role":"authenticated"}', true);
select throws_ok($$ insert into public.certificates (certificate_id, student_id, student_register_id, course_name, student_name, issue_date)
  select 'FAKE-0001', s.id, s.register_id, 'DW Course A', 'Anyone', current_date from public.students s where s.name = 'DW Unpaid' $$,
  '42501', null, 'a moderator cannot write a certificate directly');
select throws_ok($$ insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
  values ('certificate', gen_random_uuid()::text, 'dw-forged-01', 'active') $$,
  '42501', null, 'a moderator cannot mint a verification code directly');
select throws_ok($$ select public.issue_certificate((select register_id from public.students where name = 'DW Unpaid'),
  current_date, null, null, array[]::text[], null, null, null, 'dw-code-0001') $$,
  'P0001', null, 'the guarded function still refuses an unpaid student');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a1","role":"authenticated"}', true);
select throws_ok($$ insert into public.certificates (certificate_id, student_id, student_register_id, course_name, student_name, issue_date)
  select 'FAKE-0002', s.id, s.register_id, 'DW Course A', 'Anyone', current_date from public.students s where s.name = 'DW Unpaid' $$,
  '42501', null, 'nor can an admin');
select lives_ok($$ select public.record_payment_idempotent('dw-pay-1', repeat('4', 64),
  (select register_id from public.students where name = 'DW Unpaid'), 100000, 'UPI', current_date, null, null, null, 'dw-code-0002') $$,
  'recording a payment still creates its invoice code');
select lives_ok($$ select public.issue_certificate((select register_id from public.students where name = 'DW Unpaid'),
  current_date, null, null, array[]::text[], null, null, null, 'dw-code-0003') $$,
  'and a paid student still gets a certificate with its code');
reset role;
select is((select count(*)::int from public.verifiable_documents where verification_code in ('dw-code-0002', 'dw-code-0003')), 2,
  'both codes were written by the functions');

-- ── Course materials ─────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009c1","role":"authenticated"}', true);
select lives_ok($$ insert into public.course_materials (course_id, title, type, storage_path, uploaded_by)
  values ('dw-a', 'Week 1', 'pdf', 'dw-a/11111111-1111-4111-8111-111111111111.pdf', '00000000-0000-4000-8000-0000000009c1') $$,
  'a trainer adds a material in their own course folder');
select throws_ok($$ insert into public.course_materials (course_id, title, type, storage_path, uploaded_by)
  values ('dw-a', 'Borrowed', 'pdf', 'dw-b/22222222-2222-4222-8222-222222222222.pdf', '00000000-0000-4000-8000-0000000009c1') $$,
  '23514', null, 'a material cannot point at another course''s file');
select throws_ok($$ insert into public.course_materials (course_id, title, type, storage_path, uploaded_by)
  values ('dw-a', 'Sneaky', 'pdf', 'dw-a/../dw-b/x.pdf', '00000000-0000-4000-8000-0000000009c1') $$,
  '23514', null, 'nor climb out of its folder');
select throws_ok($$ insert into public.course_materials (course_id, title, type, storage_path, uploaded_by)
  values ('dw-a', 'Not mine', 'pdf', 'dw-a/33333333-3333-4333-8333-333333333333.pdf', '00000000-0000-4000-8000-0000000009a1') $$,
  '42501', null, '"uploaded by" must be the uploader');
select lives_ok($$ update public.course_materials set title = 'Week 1 notes' where title = 'Week 1' $$,
  'the title can still be edited');
select throws_ok($$ update public.course_materials set storage_path = 'dw-a/other.pdf' where title = 'Week 1 notes' $$,
  '42501', null, 'the file path cannot be changed after upload');

-- ── Invite codes ─────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009b1","role":"authenticated"}', true);
select lives_ok($$ insert into public.invite_codes (code, role, created_by, expires_at)
  values ('STAFF-ABCD-EFGH', 'staff', '00000000-0000-4000-8000-0000000009b1', now() + interval '30 days') $$,
  'a moderator creates a staff code like the app does');
select throws_ok($$ insert into public.invite_codes (code, role, created_by, expires_at)
  values ('letmein', 'staff', '00000000-0000-4000-8000-0000000009b1', now() + interval '1 day') $$,
  '42501', null, 'a hand-picked code is refused');
select throws_ok($$ insert into public.invite_codes (code, role, created_by, expires_at)
  values ('STAFF-WXYZ-WXYZ', 'staff', '00000000-0000-4000-8000-0000000009b1', now() + interval '1 year') $$,
  '42501', null, 'a code lasting more than 30 days is refused');
reset role;

select * from finish();
rollback;
