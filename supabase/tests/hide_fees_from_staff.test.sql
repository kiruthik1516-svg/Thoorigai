-- Regression tests for 20261211120000_hide_fees_from_staff: staff cannot read fees through the
-- Data API; admins and moderators read them through manager_students().
begin;
select plan(16);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000006a1', 'hf-admin@example.test', '{"role":"admin"}', '{"full_name":"HF Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000006b1', 'hf-mod@example.test', '{"role":"moderator"}', '{"full_name":"HF Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000006c1', 'hf-staff@example.test', '{"role":"staff"}', '{"full_name":"HF Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000006c2', 'hf-guest@example.test', '{"role":"staff"}', '{"full_name":"HF Guest"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, gst_inclusive) values ('hf-a', 'HF Course A', 100000, true), ('hf-b', 'HF Course B', 200000, true);
insert into public.course_trainers (course_id, trainer_id) values ('hf-a', '00000000-0000-4000-8000-0000000006c2');
update public.profiles set course_scope = 'assigned' where id = '00000000-0000-4000-8000-0000000006c2';
insert into public.students (name, phone, course, batch, total, paid)
values ('HF Student A', '9000000701', 'HF Course A', 'B1', 100000, 0),
       ('HF Student B', '9000000702', 'HF Course B', 'B1', 200000, 0);

-- ── Staff ────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000006c1","role":"authenticated"}', true);
select throws_ok($$ select total from public.students where name like 'HF Student%' $$,
  '42501', null, 'staff cannot read a student''s fee');
select throws_ok($$ select paid from public.students where name like 'HF Student%' $$,
  '42501', null, 'staff cannot read what a student has paid');
select throws_ok($$ select status from public.students where name like 'HF Student%' $$,
  '42501', null, 'staff cannot read whether a student has paid in full');
select throws_ok($$ select * from public.students $$,
  '42501', null, 'select * is refused rather than leaking the fee columns');
select is((select count(*)::int from public.students where name like 'HF Student%'), 2,
  'staff still read every other student detail');
select is((select count(*)::int from public.manager_students() where name like 'HF Student%'), 0,
  'manager_students() returns nothing to staff');
select is((public.get_dashboard_summary()->>'outstandingPaise')::bigint, 0::bigint,
  'the dashboard summary shows staff no outstanding fees');
select ok((public.get_dashboard_summary()->>'studentCount')::int >= 2,
  'the dashboard summary still counts students for staff');
select is((public.get_dashboard_summary_for_period(current_date - 1, current_date + 1)->>'outstandingPaise')::bigint, 0::bigint,
  'the period summary shows staff no outstanding fees');
select lives_ok($$ update public.students set phone = '9000000799' where name = 'HF Student B' $$,
  'staff still edit student details');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000006c2","role":"authenticated"}', true);
select is((public.get_dashboard_summary_for_period(current_date - 1, current_date + 1)->>'studentCount')::int, 1,
  'a limited trainer''s summary counts only their course');

-- ── Admins and moderators ────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000006b1","role":"authenticated"}', true);
select results_eq($$ select name, total, paid, status from public.manager_students() where name like 'HF Student%' order by name $$,
  $$ values ('HF Student A'::text, 100000::bigint, 0::bigint, 'Pending'::text), ('HF Student B'::text, 200000::bigint, 0::bigint, 'Pending'::text) $$,
  'moderators read fees through manager_students()');
select ok((public.get_dashboard_summary_for_period(current_date - 1, current_date + 1)->>'outstandingPaise')::bigint >= 300000,
  'moderators see outstanding fees in the period summary');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000006a1","role":"authenticated"}', true);
select ok((public.get_dashboard_summary()->>'outstandingPaise')::bigint >= 300000, 'admins see outstanding fees');
select lives_ok($$ update public.students set total = 150000 where name = 'HF Student A' $$, 'admins still change a fee');
select is((select total from public.manager_students() where name = 'HF Student A'), 150000::bigint,
  'the changed fee reads back through manager_students()');
reset role;

select * from finish();
rollback;
