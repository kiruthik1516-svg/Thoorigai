-- Regression tests for 20261212120000_cancel_guard_and_course_fee.
begin;
select plan(15);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000007a1', 'cg-admin@example.test', '{"role":"admin"}', '{"full_name":"CG Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007c1', 'cg-staff@example.test', '{"role":"staff"}', '{"full_name":"CG Staff"}', 'authenticated', 'authenticated');

insert into public.gst_settings (id, rate, enabled) values ('default', 18, true)
on conflict (id) do update set rate = 18, enabled = true;
insert into public.courses (id, name, fee, gst_inclusive)
values ('cg-a', 'CG Course A', 100000, true), ('cg-b', 'CG Before GST', 200000, false),
       ('cg-c', 'CG Cheap', 10000, true), ('cg-d', 'CG Rename Me', 50000, true);
insert into public.students (name, phone, course, batch, total, paid)
values ('CG Certified', '9000000801', 'CG Course A', 'B1', 100000, 0),
       ('CG Mover', '9000000802', 'CG Course A', 'B1', 90000, 0),
       ('CG Renamed', '9000000803', 'CG Rename Me', 'B1', 45000, 0);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select lives_ok($$ select public.record_payment_idempotent('cg-pay-1', repeat('1', 64),
  (select register_id from public.students where name = 'CG Certified'), 100000, 'UPI', current_date, null, null, null, 'cg-code-0001') $$,
  'the student pays in full');
select lives_ok($$ select public.issue_certificate((select register_id from public.students where name = 'CG Certified'),
  current_date, null, null, array[]::text[], null, null, null, 'cg-code-0002') $$, 'and receives a certificate');

-- ── Cancelling under a certificate ──────────────────────────────────────────
select throws_ok($$ select public.admin_cancel_payment(
  (select p.id from public.payments p join public.students s on s.id = p.student_id where s.name = 'CG Certified'), 'Entered twice') $$,
  'P0001', null, 'a payment cannot be cancelled while the student holds a certificate');
select lives_ok($$ select public.admin_revoke_certificate(
  (select c.id from public.certificates c join public.students s on s.id = c.student_id where s.name = 'CG Certified'), 'Payment bounced') $$,
  'the admin revokes the certificate first');
select lives_ok($$ select public.admin_cancel_payment(
  (select p.id from public.payments p join public.students s on s.id = p.student_id where s.name = 'CG Certified'), 'Payment bounced') $$,
  'then the payment can be cancelled');

-- ── The fee follows the course ───────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007c1","role":"authenticated"}', true);
select lives_ok($$ update public.students set course = 'cg before gst' where name = 'CG Mover' $$,
  'staff move a student to a course priced before GST');
reset role;
select results_eq($$ select course, total from public.students where name = 'CG Mover' $$,
  $$ values ('CG Before GST'::text, 236000::bigint) $$,
  'the fee becomes the new course''s fee plus GST (the old custom fee is replaced)');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select lives_ok($$ update public.students set course = 'CG Course A', total = 80000 where name = 'CG Mover' $$,
  'an admin moves a student and sets the fee in the same edit');
reset role;
select is((select total from public.students where name = 'CG Mover'), 80000::bigint, 'the admin''s fee is kept');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select lives_ok($$ select public.record_payment_idempotent('cg-pay-2', repeat('2', 64),
  (select register_id from public.students where name = 'CG Mover'), 20000, 'Cash', current_date, null, null, null, 'cg-code-0003') $$,
  'the student pays 200');
select throws_ok($$ update public.students set course = 'CG Cheap' where name = 'CG Mover' $$,
  '23514', 'COURSE_FEE_BELOW_PAID', 'a move to a course cheaper than what was paid is refused');
select lives_ok($$ update public.students set course = 'CG Course A ', comments = 'same course' where name = 'CG Mover' $$,
  'respelling the same course leaves the fee alone');
reset role;
select is((select total from public.students where name = 'CG Mover'), 80000::bigint, 'the fee is unchanged by a respelling');

-- ── Renaming a course keeps fees ─────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select lives_ok($$ update public.courses set name = 'CG Renamed Course' where id = 'cg-d' $$, 'an admin renames a course');
reset role;
select results_eq($$ select course, total from public.students where name = 'CG Renamed' $$,
  $$ values ('CG Renamed Course'::text, 45000::bigint) $$, 'enrolled students follow the new name and keep their fee');

select * from finish();
rollback;
