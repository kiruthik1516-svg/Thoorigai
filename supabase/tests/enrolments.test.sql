-- Regression tests for 20261224120000_enrolments: each student has an enrolment that follows the
-- student record, payments and certificates link to it, and fees stay hidden from staff.
begin;
select plan(18);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-000000000ea1', 'en-admin@example.test', '{"role":"admin"}', '{"full_name":"EN Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000ec1', 'en-staff@example.test', '{"role":"staff"}', '{"full_name":"EN Staff"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, duration, gst_inclusive)
values ('en-a', 'EN Course A', 100000, '6 weeks', true), ('en-b', 'EN Course B', 200000, '3 Months', true);
insert into public.course_trainers (course_id, trainer_id) values ('en-a', '00000000-0000-4000-8000-000000000ec1');
update public.profiles set course_scope = 'assigned' where id = '00000000-0000-4000-8000-000000000ec1';

insert into public.students (name, phone, course, batch, batch_start_date, total, paid)
values ('EN Student A', '9000000801', 'EN Course A', 'B1', '2026-06-01', 100000, 0),
       ('EN Student B', '9000000802', 'EN Course B', 'B1', '2026-06-01', 200000, 0);

-- ── The enrolment follows the student ───────────────────────────────────────
select results_eq(
  $$ select e.course_id, e.total, e.paid, e.batch_start_date, e.batch_end_date
       from public.enrolments e join public.students s on s.id = e.student_id where s.name = 'EN Student A' $$,
  $$ select 'en-a'::text, 100000::bigint, 0::bigint, s.batch_start_date, s.batch_end_date
       from public.students s where s.name = 'EN Student A' $$,
  'a new student gets one enrolment with the same course, fee and dates');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000ea1","role":"authenticated"}', true);

select lives_ok($$
  select public.record_payment_idempotent(
    'en-payment-key-1', repeat('a', 64),
    (select register_id from public.students where name = 'EN Student A'),
    40000, 'UPI', current_date - 1, null, null, null, 'ENVERIFY01')
$$, 'an admin records a payment');
reset role;

select is(
  (select count(*)::int from public.payments p join public.enrolments e on e.id = p.enrolment_id
     join public.students s on s.id = e.student_id where s.name = 'EN Student A'),
  1, 'the payment is linked to the enrolment');
select is(
  (select e.paid from public.enrolments e join public.students s on s.id = e.student_id where s.name = 'EN Student A'),
  40000::bigint, 'and the enrolment shows it as paid');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000ea1","role":"authenticated"}', true);
select lives_ok($$
  select public.admin_cancel_payment(
    (select p.id from public.payments p join public.students s on s.id = p.student_id where s.name = 'EN Student A'),
    'entered twice')
$$, 'an admin cancels the payment');
select lives_ok($$ update public.students set course = 'EN Course B' where name = 'EN Student A' $$,
  'an admin moves the student to another course');
reset role;

select results_eq(
  $$ select e.course_id, e.total, e.paid from public.enrolments e
       join public.students s on s.id = e.student_id where s.name = 'EN Student A' $$,
  $$ values ('en-b'::text, 200000::bigint, 0::bigint) $$,
  'the enrolment follows the new course, its fee and the cancelled payment');
select is(
  (select count(*)::int from public.enrolments e join public.students s on s.id = e.student_id where s.name = 'EN Student A'),
  1, 'and there is still only one');

update public.courses set name = 'EN Course B renamed' where id = 'en-b';
select is(
  (select count(*)::int from public.enrolments where course_id = 'en-b'), 2,
  'renaming a course keeps its enrolments');

update public.courses set duration = '6 Months' where id = 'en-b';
select is(
  (select count(*)::int from public.enrolments e join public.students s on s.id = e.student_id
    where e.course_id = 'en-b' and e.batch_end_date is distinct from s.batch_end_date),
  0, 'a new course length moves the end date on both');

-- ── Certificates ────────────────────────────────────────────────────────────
insert into public.certificates (certificate_id, student_id, student_register_id, course_name, student_name)
select 'EN-CERT-1', id, register_id, course, name from public.students where name = 'EN Student B';
select is(
  (select count(*)::int from public.certificates c join public.enrolments e on e.id = c.enrolment_id
    where c.certificate_id = 'EN-CERT-1' and e.student_id = c.student_id),
  1, 'a certificate is linked to the enrolment');

select throws_ok($$
  update public.certificates set enrolment_id =
    (select e.id from public.enrolments e join public.students s on s.id = e.student_id where s.name = 'EN Student A')
   where certificate_id = 'EN-CERT-1'
$$, '23503', null, 'it cannot be linked to another student''s enrolment');

-- ── Staff ───────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000ec1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.enrolments where course_id in ('en-a', 'en-b')), 0,
  'a limited trainer sees no enrolments outside their course');
select throws_ok($$ select total from public.enrolments $$, '42501', null, 'staff cannot read a fee');
select throws_ok($$ select paid from public.enrolments $$, '42501', null, 'nor what has been paid');
select throws_ok($$ update public.enrolments set batch = 'B2' $$, '42501', null,
  'nobody edits an enrolment directly');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000ea1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.enrolments where course_id in ('en-a', 'en-b')), 2,
  'an admin sees them all');
reset role;

-- ── Deleting ────────────────────────────────────────────────────────────────
insert into public.students (name, phone, course, batch, total, paid)
values ('EN Student C', '9000000803', 'EN Course A', 'B1', 100000, 0);
delete from public.students where name = 'EN Student C';
select is(
  (select count(*)::int from public.enrolments where course_id = 'en-a'), 0,
  'deleting a student removes the enrolment');

select * from finish();
rollback;
