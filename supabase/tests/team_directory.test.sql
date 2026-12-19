-- Tests for 20261227120000_team_directory: who is listed, and who may list them.
begin;
select plan(8);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000007a1', 'td-admin@example.test', '{"role":"admin"}', '{"full_name":"TD Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007a2', 'td-mod@example.test', '{"role":"moderator"}', '{"full_name":"TD Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007a3', 'td-staff@example.test', '{"role":"staff"}', '{"full_name":"TD Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007a4', 'td-pending@example.test', '{"role":"pending"}', '{"full_name":"TD Pending"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007a5', 'td-off@example.test', '{"role":"staff"}', '{"full_name":"TD Disabled"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007a6', 'td-gone@example.test', '{"role":"staff"}', '{"full_name":"TD Removed"}', 'authenticated', 'authenticated');

update public.profiles set disabled_at = now() where id = '00000000-0000-4000-8000-0000000007a5';
update public.profiles set removed_at = now() where id = '00000000-0000-4000-8000-0000000007a6';

set local role authenticated;

-- Staff, who cannot read other profiles directly, see the whole active team.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a3","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.profiles where full_name like 'TD %'),
  1,
  'staff can read only their own profile row'
);
select is(
  (select array_agg(full_name order by full_name) from public.team_directory() where full_name like 'TD %'),
  array['TD Admin', 'TD Moderator', 'TD Staff'],
  'staff are given the active team: admin, moderator and staff'
);
select is(
  (select role from public.team_directory() where full_name = 'TD Admin'),
  'admin',
  'each person comes with their role'
);
select is(
  (select count(*)::int from public.team_directory() where full_name in ('TD Pending', 'TD Disabled', 'TD Removed')),
  0,
  'pending, disabled and removed accounts are not listed'
);

-- An admin gets the same list.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.team_directory() where full_name like 'TD %'),
  3,
  'an admin sees the same team'
);

-- Nobody else may list the team.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a4","role":"authenticated"}', true);
select is((select count(*)::int from public.team_directory()), 0, 'a pending account gets nothing');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a5","role":"authenticated"}', true);
select is((select count(*)::int from public.team_directory()), 0, 'a disabled account gets nothing');

reset role;
select ok(
  not has_function_privilege('anon', 'public.team_directory()', 'EXECUTE'),
  'a visitor who is not signed in cannot execute it'
);

select * from finish();
rollback;
