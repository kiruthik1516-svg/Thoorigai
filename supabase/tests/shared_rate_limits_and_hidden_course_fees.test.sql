-- Regression tests for 20261214120000_shared_rate_limits_and_hidden_course_fees.
begin;
select plan(22);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000008a1', 'rl-admin@example.test', '{"role":"admin"}', '{"full_name":"RL Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008b1', 'rl-mod@example.test', '{"role":"moderator"}', '{"full_name":"RL Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008c1', 'rl-staff@example.test', '{"role":"staff"}', '{"full_name":"RL Staff"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, gst_inclusive) values ('rl-a', 'RL Course A', 150000, true);
insert into public.students (name, phone, course, batch, total, paid)
values ('RL Student', '9000000901', 'RL Course A', 'B1', 150000, 0);

-- ── 1. Shared rate limits ────────────────────────────────────────────────────
select is((select public.consume_rate_limit('rl-key', 2, 60) ->> 'success'), 'true', 'the first request is allowed');
select is((select public.consume_rate_limit('rl-key', 2, 60) ->> 'success'), 'true', 'the second request is allowed');
select is((select public.consume_rate_limit('rl-key', 2, 60) ->> 'success'), 'false', 'the third request in the window is refused');
select ok((select (public.consume_rate_limit('rl-key', 2, 60) ->> 'retryAfterSeconds')::int between 1 and 60),
  'a refusal says how long to wait');
select is((select public.consume_rate_limit('rl-other', 2, 60) ->> 'success'), 'true', 'other keys have their own count');
select is((select hits from private.rate_limit_counters where key = 'rl-key'), 2, 'refused requests are not counted');

-- A counter from long ago starts again; the window just before still counts in part.
update private.rate_limit_counters set window_start = window_start - interval '1 day', hits = 2 where key = 'rl-key';
select is((select public.consume_rate_limit('rl-key', 2, 60) ->> 'success'), 'true', 'an old counter no longer limits');
-- The previous window counts for what is left of it, hits * (1 - elapsed / 60), and the function reads the
-- real clock. 50 hits fell below the limit of 2 in the last 2.4 seconds of a clock minute, so this test
-- failed about 1 run in 25. A million hits keeps it above the limit until the last 0.12 milliseconds.
update private.rate_limit_counters set window_start = window_start - interval '60 seconds', hits = 1000000, previous_hits = 0
 where key = 'rl-other';
select is((select public.consume_rate_limit('rl-other', 2, 60) ->> 'success'), 'false',
  'a burst in the previous window still limits the next one');
select throws_ok($$ select public.consume_rate_limit('', 2, 60) $$, '22023', null, 'an empty key is refused');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select throws_ok($$ select public.consume_rate_limit('rl-key', 2, 60) $$, '42501', null,
  'signed-in users cannot use the rate limiter, not even admins');
select throws_ok($$ select * from private.rate_limit_counters $$, '42501', null, 'nor read the counters');
reset role;
set local role anon;
select throws_ok($$ select public.consume_rate_limit('rl-key', 2, 60) $$, '42501', null, 'nor can signed-out callers');
reset role;

-- ── 2. Trigger functions ────────────────────────────────────────────────────
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
              and (has_function_privilege('authenticated', p.oid, 'execute')
                   or has_function_privilege('anon', p.oid, 'execute'))), 0,
  'no trigger function is executable through the API');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008c1","role":"authenticated"}', true);
select lives_ok($$ update public.students set batch = 'B2' where name = 'RL Student' $$,
  'triggers still fire on a staff edit');
reset role;
select is((select batch from public.students where name = 'RL Student'), 'B2',
  'and the edit is saved');

-- ── 3. Course fees ───────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008c1","role":"authenticated"}', true);
select throws_ok($$ select fee from public.courses where id = 'rl-a' $$, '42501', null, 'staff cannot read a course price');
select throws_ok($$ select * from public.courses $$, '42501', null, 'select * is refused rather than leaking the price');
select is((select name from public.courses where id = 'rl-a'), 'RL Course A', 'staff still read the course itself');
select is((select count(*)::int from public.manager_courses()), 0, 'manager_courses() returns nothing to staff');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008b1","role":"authenticated"}', true);
select is((select fee from public.manager_courses() where id = 'rl-a'), 150000::bigint, 'moderators read the price');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select lives_ok($$ update public.courses set fee = 160000 where id = 'rl-a' $$, 'admins still change a price');
reset role;
select is((select fee from public.courses where id = 'rl-a'), 160000::bigint, 'and the new price is saved');

select * from finish();
rollback;
