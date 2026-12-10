-- Regression tests for 20261223120000_mfa_enforcement.
begin;
select plan(11);

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'require_mfa')),
  0, 'every public table has the require_mfa policy');
select ok(
  exists (select 1 from pg_roles where rolname = 'authenticator' and 'pgrst.db_pre_request=guard.check_request' = any (rolconfig)),
  'the Data API runs the request check');

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-000000000aa1', 'mfa-on@example.test', '{"role":"admin"}', '{"full_name":"MFA On"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000aa2', 'mfa-off@example.test', '{"role":"admin"}', '{"full_name":"MFA Off"}', 'authenticated', 'authenticated');
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
values ('00000000-0000-4000-8000-000000000af1', '00000000-0000-4000-8000-000000000aa1', 'totp', 'verified', now(), now(), 'test');
insert into public.courses (id, name, fee, gst_inclusive) values ('mfa-a', 'MFA Course', 1000, true);

-- ── Password only, with an authenticator set up ──────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000aa1","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.courses where id = 'mfa-a'), 0, 'password alone reads no courses');
select is((select count(*)::int from public.profiles), 1, 'and only its own profile');
select set_config('request.method', 'GET', true);
select set_config('request.path', '/profiles', true);
select lives_ok($$ select guard.check_request() $$, 'it may ask for its own profile');
select set_config('request.path', '/rpc/manager_students', true);
select throws_ok($$ select guard.check_request() $$, '42501', null, 'but may not call a function');
select set_config('request.method', 'PATCH', true);
select set_config('request.path', '/profiles', true);
select throws_ok($$ select guard.check_request() $$, '42501', null, 'nor change its profile');

-- ── After entering the code ──────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000aa1","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$ select guard.check_request() $$, 'with the code, requests pass');
select is((select count(*)::int from public.courses where id = 'mfa-a'), 1, 'and courses are readable');

-- ── No authenticator set up yet ──────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000aa2","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$ select guard.check_request() $$, 'an account without an authenticator is unaffected');
select is((select count(*)::int from public.courses where id = 'mfa-a'), 1, 'and reads as before');

select * from finish();
rollback;
