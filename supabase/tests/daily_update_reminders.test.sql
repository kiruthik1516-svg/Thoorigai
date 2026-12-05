-- Regression tests for 20261208120000_daily_update_reminders: the 6 pm reminder and reply notifications.
begin;
select plan(17);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000003a1', 'dr-admin@example.test', '{"role":"admin"}', '{"full_name":"DR Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000003b1', 'dr-mod@example.test', '{"role":"moderator"}', '{"full_name":"DR Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000003c1', 'dr-staff@example.test', '{"role":"staff"}', '{"full_name":"DR Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000003c2', 'dr-staff2@example.test', '{"role":"staff"}', '{"full_name":"DR Staff Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000003c3', 'dr-gone@example.test', '{"role":"staff"}', '{"full_name":"DR Disabled"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000003d1', 'dr-pending@example.test', '{}', '{"full_name":"DR Pending"}', 'authenticated', 'authenticated');
update public.profiles set disabled_at = now() where id = '00000000-0000-4000-8000-0000000003c3';

-- Monday 7 Dec 2026: DR Staff posted, DR Mod is on leave, DR Staff Two and DR Admin have not posted.
insert into public.daily_updates (id, user_id, work_date, status, done)
values
  ('00000000-0000-4000-8000-0000000003e1', '00000000-0000-4000-8000-0000000003c1', '2026-12-07', 'posted', 'Took the batch'),
  ('00000000-0000-4000-8000-0000000003e2', '00000000-0000-4000-8000-0000000003b1', '2026-12-07', 'leave', '');

create temp view dr_reminders as
  select user_id from public.notifications
   where entity_type = 'daily_update_reminder' and entity_id = '2026-12-07'
     and user_id::text like '00000000-0000-4000-8000-0000000003%';

-- ── The reminder ─────────────────────────────────────────────────────────────
select is(public.send_daily_update_reminders('2026-12-06'), 0, 'no reminders on a Sunday');
select ok(public.send_daily_update_reminders('2026-12-07') >= 2, 'reminders go out on a Monday');
select is((select count(*)::int from dr_reminders), 2, 'two of the test team are reminded');
select ok(exists (select 1 from dr_reminders where user_id = '00000000-0000-4000-8000-0000000003c2'),
  'staff who have not posted are reminded');
select ok(exists (select 1 from dr_reminders where user_id = '00000000-0000-4000-8000-0000000003a1'),
  'admins who have not posted are reminded too');
select ok(not exists (select 1 from dr_reminders where user_id in (
    '00000000-0000-4000-8000-0000000003c1', '00000000-0000-4000-8000-0000000003b1')),
  'people who posted, or marked the day as leave, are not reminded');
select ok(not exists (select 1 from dr_reminders where user_id in (
    '00000000-0000-4000-8000-0000000003c3', '00000000-0000-4000-8000-0000000003d1')),
  'disabled and pending accounts are not reminded');
select is(public.send_daily_update_reminders('2026-12-07'), 0, 'a second run sends nothing more');
select is((select link from public.notifications n join dr_reminders r using (user_id)
            where n.entity_type = 'daily_update_reminder' limit 1),
  '/daily-updates', 'the reminder opens the daily updates page');

create function pg_temp.reminder_schedule() returns text language plpgsql as $f$
declare v_schedule text;
begin
  if to_regclass('cron.job') is null then return 'pg_cron not installed'; end if;
  execute 'select schedule from cron.job where jobname = $1' into v_schedule using 'daily-update-reminders';
  return coalesce(v_schedule, 'not scheduled');
end
$f$;
select ok(pg_temp.reminder_schedule() in ('30 12 * * 1-6', 'pg_cron not installed'),
  'where pg_cron is installed, the reminder runs at 18:00 India time, Monday to Saturday');

-- ── Replies notify the other side ────────────────────────────────────────────
create temp view dr_reply_notes as
  select user_id, title, message, link from public.notifications
   where entity_type = 'daily_update' and entity_id = '00000000-0000-4000-8000-0000000003e1';
grant select on dr_reply_notes to authenticated;

set local role authenticated;
select throws_ok($$ select public.send_daily_update_reminders() $$, '42501', null,
  'signed-in users cannot send reminders themselves');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000003b1","role":"authenticated"}', true);
select lives_ok($$ select public.add_daily_update_reply('00000000-0000-4000-8000-0000000003e1', 'Good work, add the marks too') $$,
  'a moderator replies');
reset role;
select is((select title || ' | ' || link from dr_reply_notes where user_id = '00000000-0000-4000-8000-0000000003c1'),
  'New reply on your daily update | /daily-updates', 'the author hears about a manager''s reply');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000003a1","role":"authenticated"}', true);
select lives_ok($$ select public.acknowledge_daily_update('00000000-0000-4000-8000-0000000003e1') $$, 'an admin marks it as seen');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000003c1","role":"authenticated"}', true);
select lives_ok($$ select public.add_daily_update_reply('00000000-0000-4000-8000-0000000003e1', 'Done, marks are in') $$,
  'the author replies');
reset role;
select is((select array_agg(user_id order by user_id) from dr_reply_notes where title = 'DR Staff replied on their daily update'),
  array['00000000-0000-4000-8000-0000000003a1', '00000000-0000-4000-8000-0000000003b1']::uuid[],
  'the author''s reply reaches the managers who replied or marked it as seen');
select is((select count(*)::int from dr_reply_notes where user_id = '00000000-0000-4000-8000-0000000003c1'), 1,
  'nobody is notified about their own reply');

select * from finish();
rollback;
