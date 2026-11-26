-- Regression tests for 20261126120000_remove_former_users.
begin;
select plan(16);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000000c1', 'rm-admin@example.test', '{"role":"admin"}', '{"full_name":"RM Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'rm-staff@example.test', '{"role":"staff"}', '{"full_name":"RM Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'rm-other@example.test', '{"role":"staff"}', '{"full_name":"RM Other"}', 'authenticated', 'authenticated');

update public.profiles
   set contact_details = '{"phone":"9000000401","email":"rm-staff@example.test"}', metadata = '{"department":"Design"}'
 where id = '00000000-0000-4000-8000-0000000000c2';

insert into public.courses (id, name, fee) values ('rm-c1', 'RM Course', 100000);
insert into public.course_trainers (course_id, trainer_id)
values ('rm-c1', '00000000-0000-4000-8000-0000000000c2'), ('rm-c1', '00000000-0000-4000-8000-0000000000c3');
insert into public.notifications (user_id, title, message)
values ('00000000-0000-4000-8000-0000000000c2', 'Mine', 'for the leaver'), ('00000000-0000-4000-8000-0000000000c3', 'Theirs', 'for the other');
insert into public.audit_log (table_name, record_id, action, changed_by, new_values)
values ('students', gen_random_uuid(), 'insert', '00000000-0000-4000-8000-0000000000c2', '{"probe":"rm"}');

-- ── Who may remove ────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
select throws_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000c3') $$,
  '42501', null, 'staff cannot remove accounts');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select throws_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000c1') $$,
  '22023', null, 'admins cannot remove their own account');
select throws_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000c2') $$,
  '22023', null, 'an account must be disabled before it can be removed');
select throws_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000ff') $$,
  'P0002', null, 'an unknown account is reported as not found');

-- ── Removing a disabled account ───────────────────────────────────────────
select lives_ok(
  $$ select public.admin_set_user_disabled('00000000-0000-4000-8000-0000000000c2', true) $$,
  'an admin disables the account first');
select lives_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000c2') $$,
  'an admin removes the disabled account');
reset role;

select results_eq(
  $$ select full_name, role, contact_details, metadata, removed_at is not null, removed_by from public.profiles where id = '00000000-0000-4000-8000-0000000000c2' $$,
  $$ values ('Former staff member'::text, 'pending'::text, '{}'::jsonb, '{}'::jsonb, true, '00000000-0000-4000-8000-0000000000c1'::uuid) $$,
  'personal details are cleared and who removed the account is recorded');
select is(
  (select count(*)::int from public.course_trainers where trainer_id = '00000000-0000-4000-8000-0000000000c2'),
  0, 'the removed person is no longer a trainer');
select is(
  (select count(*)::int from public.course_trainers where trainer_id = '00000000-0000-4000-8000-0000000000c3'),
  1, 'other trainers are untouched');
select is(
  (select count(*)::int from public.notifications where user_id in ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c3')),
  1, 'only the removed person''s notifications are deleted');
select is(
  (select count(*)::int from public.audit_log where changed_by = '00000000-0000-4000-8000-0000000000c2' and new_values = '{"probe":"rm"}'),
  1, 'the removed person''s audit history keeps its attribution');
select ok(
  exists (select 1 from public.audit_log where record_id = '00000000-0000-4000-8000-0000000000c2'
          and changed_by = '00000000-0000-4000-8000-0000000000c1' and new_values = '{"removed": true}'),
  'removal is itself audited');

-- ── Retrying and re-enabling ──────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select lives_ok(
  $$ select public.admin_remove_user('00000000-0000-4000-8000-0000000000c2') $$,
  'removing again is a harmless no-op so a half-finished removal can be retried');
select throws_ok(
  $$ select public.admin_set_user_disabled('00000000-0000-4000-8000-0000000000c2', false) $$,
  '22023', null, 'a removed account can never be re-enabled');
reset role;
select is(
  (select count(*)::int from public.audit_log where record_id = '00000000-0000-4000-8000-0000000000c2' and new_values = '{"removed": true}'),
  1, 'the retry did not write a second audit row');
select ok(
  (select disabled_at is not null from public.profiles where id = '00000000-0000-4000-8000-0000000000c2'),
  'the removed account stays disabled');

select * from finish();
rollback;
