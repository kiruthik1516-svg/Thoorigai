-- Regression tests for 20261207120000_daily_updates: the team work log.
begin;
select plan(31);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000002a1', 'du-admin@example.test', '{"role":"admin"}', '{"full_name":"DU Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000002b1', 'du-mod@example.test', '{"role":"moderator"}', '{"full_name":"DU Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000002c1', 'du-staff@example.test', '{"role":"staff"}', '{"full_name":"DU Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000002c2', 'du-staff2@example.test', '{"role":"staff"}', '{"full_name":"DU Staff Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000002c3', 'du-gone@example.test', '{"role":"staff"}', '{"full_name":"DU Disabled"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000002d1', 'du-pending@example.test', '{}', '{"full_name":"DU Pending"}', 'authenticated', 'authenticated');
update public.profiles set disabled_at = now() where id = '00000000-0000-4000-8000-0000000002c3';

insert into public.courses (id, name, fee, gst_inclusive) values ('du-a', 'DU Course A', 100000, false);

-- Audit rows the draft counts (DU Staff, today) and ones it must not (yesterday; someone else).
insert into public.audit_log (table_name, record_id, action, changed_by, changed_at, new_values)
values
  ('attendance', 'att-1', 'insert', '00000000-0000-4000-8000-0000000002c1', now(), '{"student_id":"s-1","course_id":"du-a"}'),
  ('attendance', 'att-2', 'update', '00000000-0000-4000-8000-0000000002c1', now(), '{"student_id":"s-1","course_id":"du-a"}'),
  ('students', 'stu-1', 'insert', '00000000-0000-4000-8000-0000000002c1', now(), '{}'),
  ('assessment_results', 'res-1', 'insert', '00000000-0000-4000-8000-0000000002c1', now(), '{}'),
  ('assessment_results', 'res-1', 'update', '00000000-0000-4000-8000-0000000002c1', now(), '{}'),
  ('attendance', 'att-0', 'insert', '00000000-0000-4000-8000-0000000002c1', now() - interval '1 day', '{"student_id":"s-2","course_id":"du-a"}'),
  ('attendance', 'att-9', 'insert', '00000000-0000-4000-8000-0000000002c2', now(), '{"student_id":"s-3","course_id":"du-a"}');

-- ── Staff: the draft and their own updates ───────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000002c1","role":"authenticated"}', true);

select is((public.my_daily_activity() ->> 'attendanceMarks')::int, 2,
  'the draft counts only the caller''s own attendance marks from today');
select is((public.my_daily_activity() ->> 'attendanceStudents')::int, 1, 'the draft counts distinct students marked');
select is(public.my_daily_activity() -> 'attendanceCourses', '["DU Course A"]'::jsonb, 'the draft names the courses marked');
select is((public.my_daily_activity() ->> 'studentsAdded')::int, 1, 'the draft counts students added');
select is((public.my_daily_activity() ->> 'scoresEntered')::int, 1, 'the draft counts each score once');
select is((public.my_daily_activity(public.current_india_date() - 1) ->> 'attendanceMarks')::int, 1,
  'the draft for yesterday counts yesterday only');

select lives_ok($$ select public.save_daily_update(public.current_india_date(), 'posted', '  Took the morning batch  ', 'Grade tests', '') $$,
  'staff post today''s update');
select is((select done from public.daily_updates where user_id = '00000000-0000-4000-8000-0000000002c1' and work_date = public.current_india_date()),
  'Took the morning batch', 'the text is trimmed');
select is((select (activity ->> 'attendanceMarks')::int from public.daily_updates
            where user_id = '00000000-0000-4000-8000-0000000002c1' and work_date = public.current_india_date()),
  2, 'the day''s activity is stored with the update');
select lives_ok($$ select public.save_daily_update(public.current_india_date() - 1, 'leave', '', 'ignored', 'ignored') $$,
  'staff mark yesterday as leave without writing anything');
select is((select next_plan || blockers from public.daily_updates
            where user_id = '00000000-0000-4000-8000-0000000002c1' and work_date = public.current_india_date() - 1),
  '', 'a leave day keeps no plan or blockers');
select throws_ok($$ select public.save_daily_update(public.current_india_date() - 2, 'posted', 'late', '', '') $$,
  '22023', null, 'an update older than yesterday is locked');
select throws_ok($$ select public.save_daily_update(public.current_india_date() + 1, 'posted', 'early', '', '') $$,
  '22023', null, 'an update cannot be written ahead of its day');
select throws_ok($$ select public.save_daily_update(public.current_india_date(), 'posted', '   ', '', '') $$,
  '22023', null, 'a posted update needs to say what was done');
select throws_ok($$ insert into public.daily_updates (user_id, work_date, done) values ('00000000-0000-4000-8000-0000000002c1', public.current_india_date() - 5, 'x') $$,
  '42501', null, 'staff cannot write the table directly (and so cannot skip the edit window)');
select throws_ok($$ update public.daily_updates set acknowledged_by_name = 'Me' $$,
  '42501', null, 'staff cannot acknowledge their own update by editing the row');
select throws_ok($$ select public.acknowledge_daily_update((select id from public.daily_updates limit 1)) $$,
  '42501', null, 'staff cannot acknowledge updates');
select is((select count(*)::int from public.daily_updates), 2, 'staff see their own two updates');

-- ── Another staff member sees none of it ─────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000002c2","role":"authenticated"}', true);
select is((select count(*)::int from public.daily_updates), 0, 'staff cannot read a colleague''s updates');
select throws_ok($$ select public.add_daily_update_reply(
    (select id from public.daily_updates where user_id = '00000000-0000-4000-8000-0000000002c1' limit 1), 'hi') $$,
  'P0002', null, 'staff cannot reply to a colleague''s update');
reset role;
create temp table du_ids on commit drop as
  select id from public.daily_updates
   where user_id = '00000000-0000-4000-8000-0000000002c1' and work_date = public.current_india_date();
grant select on du_ids to authenticated;
set local role authenticated;

-- ── Moderator: reads everyone, acknowledges and replies ──────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000002b1","role":"authenticated"}', true);
select is((select count(*)::int from public.daily_updates where user_id = '00000000-0000-4000-8000-0000000002c1'), 2,
  'moderators read staff updates');
select is(public.acknowledge_daily_update((select id from du_ids)) ->> 'acknowledged_by_name', 'DU Mod',
  'moderators acknowledge an update, and their name is kept with it');
select lives_ok($$ select public.add_daily_update_reply((select id from du_ids), 'Good work, thanks') $$,
  'moderators reply');
select lives_ok($$ select public.save_daily_update(public.current_india_date(), 'posted', 'Reviewed updates', '', '') $$,
  'moderators post their own update');
select throws_ok($$ select public.acknowledge_daily_update(
    (select id from public.daily_updates where user_id = '00000000-0000-4000-8000-0000000002b1')) $$,
  'P0002', null, 'nobody acknowledges their own update');

-- ── Back to the staff member: the reply, a reply back, and edits ─────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000002c1","role":"authenticated"}', true);
select is((select author_name from public.daily_update_replies), 'DU Mod',
  'staff read the replies to their update, with the manager''s name');
select lives_ok($$ select public.add_daily_update_reply((select id from du_ids), 'Thank you') $$,
  'staff reply on their own update');
select lives_ok($$ select public.save_daily_update(public.current_india_date(), 'posted', 'Took the morning batch', 'Grade tests', '') $$,
  'saving the same text again');
select ok((select acknowledged_at is not null from public.daily_updates where id = (select id from du_ids)),
  'an unchanged update stays acknowledged');
select is(public.save_daily_update(public.current_india_date(), 'posted', 'Took both batches', 'Grade tests', '') ->> 'acknowledged_at',
  null, 'a changed update needs acknowledging again');

-- ── Accounts outside the team ────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000002c3","role":"authenticated"}', true);
select throws_ok($$ select public.save_daily_update(public.current_india_date(), 'posted', 'x', '', '') $$,
  '42501', null, 'disabled accounts cannot post');

reset role;
select * from finish();
rollback;
