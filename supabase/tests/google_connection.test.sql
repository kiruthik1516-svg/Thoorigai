-- Regression tests for 20261222120000_google_connection: one connected Google account, its token kept in Vault.
begin;
select plan(14);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000004a1', 'gc-admin@example.test', '{"role":"admin"}', '{"full_name":"GC Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000004b1', 'gc-mod@example.test', '{"role":"moderator"}', '{"full_name":"GC Mod"}', 'authenticated', 'authenticated');

-- ── Saving ───────────────────────────────────────────────────────────────────
select throws_ok(
  $$ select public.google_save_connection('master@example.test', array['drive'], '   ', '00000000-0000-4000-8000-0000000004a1') $$,
  '22023', null, 'a blank refresh token is refused');
select lives_ok(
  $$ select public.google_save_connection('master@example.test', array['drive','forms'], 'refresh-one', '00000000-0000-4000-8000-0000000004a1') $$,
  'a connection can be saved');
select is((select count(*)::int from public.google_connection), 1, 'one connection exists');
select is(public.google_refresh_token(), 'refresh-one', 'the token is read back from the vault');
select ok(not exists (select 1 from public.google_connection where to_jsonb(google_connection)::text like '%refresh-one%'),
  'the token is not in the table');

-- ── Reconnecting replaces, never duplicates ─────────────────────────────────
select lives_ok(
  $$ select public.google_save_connection('other@example.test', array['drive'], 'refresh-two', '00000000-0000-4000-8000-0000000004a1') $$,
  'reconnecting works');
select is((select count(*)::int from public.google_connection), 1, 'still one connection');
select is(public.google_refresh_token(), 'refresh-two', 'the new token replaced the old one');
select is((select count(*)::int from vault.secrets where name = 'google_refresh_token'), 1, 'one stored token');

-- ── Status ───────────────────────────────────────────────────────────────────
select public.google_mark_status('needs_reconnect', 'invalid_grant');
select is((select status from public.google_connection), 'needs_reconnect', 'a refused login is recorded');
select public.google_mark_status('connected');
select ok((select status = 'connected' and last_error is null from public.google_connection), 'a good check clears the error');
select throws_ok($$ select public.google_mark_status('weird') $$, '22023', null, 'unknown statuses are refused');

-- ── Disconnecting ────────────────────────────────────────────────────────────
select public.google_disconnect();
select ok(not exists (select 1 from public.google_connection) and not exists (select 1 from vault.secrets where name = 'google_refresh_token'),
  'disconnecting removes the row and the stored token');

select * from finish();
rollback;
