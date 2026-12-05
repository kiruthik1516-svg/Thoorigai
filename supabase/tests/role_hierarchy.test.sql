-- Regression tests for 20261206120000_role_hierarchy: Admin > Moderator > Staff.
begin;
select plan(38);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000001a1', 'rh-admin@example.test', '{"role":"admin"}', '{"full_name":"RH Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001b1', 'rh-mod@example.test', '{"role":"moderator"}', '{"full_name":"RH Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001b2', 'rh-mod2@example.test', '{"role":"moderator"}', '{"full_name":"RH Mod Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001c1', 'rh-staff@example.test', '{"role":"staff"}', '{"full_name":"RH Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001c2', 'rh-staff2@example.test', '{"role":"staff"}', '{"full_name":"RH Staff Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001d1', 'rh-pending@example.test', '{}', '{"full_name":"RH Pending"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001d2', 'rh-invitee@example.test', '{}', '{"full_name":"RH Invitee"}', 'authenticated', 'authenticated');

select is((select role from public.profiles where id = '00000000-0000-4000-8000-0000000001b1'), 'moderator',
  'a moderator invited through app metadata gets the moderator role');

insert into public.courses (id, name, fee, gst_inclusive) values ('rh-a', 'RH Course A', 100000, false);
insert into public.gst_settings (id, rate, enabled) values ('default', 18, true)
on conflict (id) do update set rate = 18, enabled = true;
insert into public.students (name, phone, course, batch, total, paid)
values ('RH Student', '9000000501', 'RH Course A', 'R1', 100000, 0);
insert into public.invite_codes (code, role, created_by, expires_at)
values ('ADMIN-RHAA-0001', 'admin', '00000000-0000-4000-8000-0000000001a1', now() + interval '1 day'),
       ('MOD-RHAA-0001', 'moderator', '00000000-0000-4000-8000-0000000001a1', now() + interval '1 day'),
       ('STAFF-RHAA-0001', 'staff', '00000000-0000-4000-8000-0000000001a1', now() + interval '1 day');
-- Supabase grants new public tables to authenticated by default (no migration grants invite_codes);
-- a bare Postgres does not, so this mirrors the hosted setup. RLS still decides which rows.
grant select, insert, update, delete on public.invite_codes to authenticated;
insert into public.notifications (title, message, recipient_role) values ('RH admin notice', 'x', 'admin');
insert into public.audit_log (table_name, record_id, action, changed_by, new_values)
values ('rh', gen_random_uuid(), 'update', '00000000-0000-4000-8000-0000000001a1', '{}');

-- ── Moderator: day-to-day work on every course ────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001b1","role":"authenticated"}', true);

select is(public.can_access_course('rh-a'), true, 'moderators reach a course without being assigned to it');
select is((select count(*)::int from public.students where name = 'RH Student'), 1, 'moderators see students of every course');
select lives_ok($$ select public.create_student_with_payment(
  '{"name":"RH Enrol","phone":"9","course":"RH Course A","batch":"R","total":"100000"}'::jsonb, 100000, current_date, 'rh-code-0001') $$,
  'moderators enrol a student with a fee and a payment');
select lives_ok($$ select public.record_payment_idempotent('rh-pay-1', repeat('7', 64),
  (select register_id from public.students where name = 'RH Student'), 10000, 'UPI', current_date, null, null, null, 'rh-code-0002') $$,
  'moderators record payments');
select ok((select count(*) from public.payments where student_register_id = (select register_id from public.students where name = 'RH Student')) = 1,
  'moderators read payments');
select throws_ok($$ select public.admin_cancel_payment(
  (select id::text from public.payments where student_register_id = (select register_id from public.students where name = 'RH Student')), 'test') $$,
  '42501', null, 'moderators cannot cancel a payment');
select throws_ok($$ update public.students set total = 1 where name = 'RH Student' $$,
  '42501', null, 'moderators cannot change a fee');
delete from public.students where name = 'RH Student';
select is((select count(*)::int from public.students where name = 'RH Student'), 1, 'moderators cannot delete students');

select lives_ok($$ insert into public.courses (id, name, fee) values ('rh-b', 'RH Course B', 1) $$, 'moderators create courses');
select lives_ok($$ update public.courses set fee = 2 where id = 'rh-b' $$, 'moderators edit courses');
delete from public.courses where id = 'rh-b';
select is((select count(*)::int from public.courses where id = 'rh-b'), 1, 'moderators cannot delete courses');
select lives_ok($$ insert into public.course_trainers (course_id, trainer_id) values ('rh-a', '00000000-0000-4000-8000-0000000001c1') $$,
  'moderators assign trainers');
select lives_ok($$ select public.issue_certificate(
  (select register_id from public.students where name = 'RH Enrol'), current_date, null, null, null, null, null, null, 'rh-cert-0001') $$,
  'moderators issue certificates');
select throws_ok($$ select public.admin_revoke_certificate(
  (select id from public.certificates where course_name = 'RH Course A' limit 1), 'test') $$,
  '42501', null, 'moderators cannot revoke a certificate');

select ok((select count(*) from public.gst_settings) >= 1, 'moderators read the GST rate');
update public.gst_settings set rate = 5;
select is((select rate from public.gst_settings where id = 'default'), 18::numeric, 'moderators cannot change GST');
select is((select count(*)::int from public.audit_log where table_name = 'rh'), 0, 'moderators cannot read the audit log');
select is((select count(*)::int from public.notifications where title = 'RH admin notice'), 1,
  'moderators get the notices sent to admins');

-- ── Moderator: staff accounts only ────────────────────────────────────────
select lives_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001d1', 'staff') $$,
  'moderators approve a pending sign-up as staff');
select is((select role from public.profiles where id = '00000000-0000-4000-8000-0000000001d1'), 'staff', 'the sign-up is now staff');
select throws_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001c1', 'moderator') $$,
  '42501', null, 'moderators cannot make anyone a moderator');
select throws_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001a1', 'staff') $$,
  '42501', null, 'moderators cannot demote an admin');
select throws_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001b2', 'staff') $$,
  '42501', null, 'moderators cannot change another moderator');
select lives_ok($$ select public.admin_set_user_disabled('00000000-0000-4000-8000-0000000001c2', true) $$,
  'moderators disable a staff account');
select throws_ok($$ select public.admin_set_user_disabled('00000000-0000-4000-8000-0000000001a1', true) $$,
  '42501', null, 'moderators cannot disable an admin');
select throws_ok($$ select public.admin_remove_user('00000000-0000-4000-8000-0000000001c2') $$,
  '42501', null, 'moderators cannot permanently remove a user');
select throws_ok($$ update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000001c1' $$,
  '42501', null, 'moderators cannot change a role by editing the profile');
update public.profiles set full_name = 'Renamed by mod' where id = '00000000-0000-4000-8000-0000000001a1';
select is((select full_name from public.profiles where id = '00000000-0000-4000-8000-0000000001a1'), 'RH Admin',
  'moderators cannot edit an admin profile');
select lives_ok($$ update public.profiles set full_name = 'RH Staff Renamed' where id = '00000000-0000-4000-8000-0000000001c1' $$,
  'moderators edit a staff profile');

select results_eq($$ select role from public.invite_codes where code like '%-RHAA-0001' order by role $$,
  $$ values ('staff'::text) $$, 'moderators see staff invite codes only');
select lives_ok($$ insert into public.invite_codes (code, role, created_by, expires_at)
  values ('STAFF-RHMM-2345', 'staff', '00000000-0000-4000-8000-0000000001b1', now() + interval '1 day') $$,
  'moderators create staff invite codes');
select throws_ok($$ insert into public.invite_codes (code, role, created_by, expires_at)
  values ('ADMIN-RHMM-0001', 'admin', '00000000-0000-4000-8000-0000000001b1', now() + interval '1 day') $$,
  '42501', null, 'moderators cannot create admin invite codes');

-- ── Admin ─────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001a1","role":"authenticated"}', true);
select lives_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001c1', 'moderator') $$,
  'admins make a staff member a moderator');
select lives_ok($$ select public.admin_change_profile_role('00000000-0000-4000-8000-0000000001b2', 'staff') $$,
  'admins move a moderator back to staff');
select lives_ok($$ select public.admin_cancel_payment(
  (select id::text from public.payments where student_register_id = (select register_id from public.students where name = 'RH Student')), 'test') $$,
  'admins still cancel payments');
reset role;

-- ── Invite codes rank roles: upgrade only ─────────────────────────────────
select is(public.redeem_invite_code('MOD-RHAA-0001', '00000000-0000-4000-8000-0000000001d2', 'rh-invitee@example.test'),
  'moderator', 'a moderator code turns a pending account into a moderator');
select is(public.redeem_invite_code('STAFF-RHAA-0001', '00000000-0000-4000-8000-0000000001b1', 'rh-mod@example.test'),
  'moderator', 'a staff code never downgrades a moderator');

select * from finish();
rollback;
