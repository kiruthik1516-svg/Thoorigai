-- Regression tests for 20261213120000_payment_date_floor.
begin;
select plan(4);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000008a1', 'pd-admin@example.test', '{"role":"admin"}', '{"full_name":"PD Admin"}', 'authenticated', 'authenticated');
insert into public.courses (id, name, fee, gst_inclusive) values ('pd-a', 'PD Course', 100000, true);
insert into public.students (name, phone, course, batch, total, paid)
values ('PD Student', '9000000901', 'PD Course', 'B1', 100000, 0);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated"}', true);
select throws_ok($$ select public.record_payment_idempotent('pd-1', repeat('1', 64),
  (select register_id from public.students where name = 'PD Student'), 1000, 'UPI', date '2006-04-12', null, null, null, 'pd-code-0001') $$,
  '23514', null, 'a payment dated before 2020 is refused (a typo for 2026)');
select throws_ok($$ select public.record_payment_idempotent('pd-2', repeat('2', 64),
  (select register_id from public.students where name = 'PD Student'), 1000, 'UPI', date '2019-12-31', null, null, null, 'pd-code-0002') $$,
  '23514', null, 'the last day of 2019 is refused');
select lives_ok($$ select public.record_payment_idempotent('pd-3', repeat('3', 64),
  (select register_id from public.students where name = 'PD Student'), 1000, 'UPI', date '2020-01-01', null, null, null, 'pd-code-0003') $$,
  '1 January 2020 is accepted');
reset role;
select is((select count(*)::int from public.payments p join public.students s on s.id = p.student_id where s.name = 'PD Student'), 1,
  'only the 2020 payment was saved');

select * from finish();
rollback;
