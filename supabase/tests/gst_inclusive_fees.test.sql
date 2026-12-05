-- Regression tests for 20261210120000_gst_inclusive_fees_and_payment_methods: GST is never added
-- on top of the balance, and payment methods come from one list.
begin;
select plan(16);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000005a1', 'gi-admin@example.test', '{"role":"admin"}', '{"full_name":"GI Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000005b1', 'gi-mod@example.test', '{"role":"moderator"}', '{"full_name":"GI Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000005c1', 'gi-staff@example.test', '{"role":"staff"}', '{"full_name":"GI Staff"}', 'authenticated', 'authenticated');

insert into public.gst_settings (id, rate, enabled) values ('default', 18, true)
on conflict (id) do update set rate = 18, enabled = true;
insert into public.courses (id, name, fee, gst_inclusive)
values ('gi-excl', 'GI Before GST', 100000, false), ('gi-incl', 'GI With GST', 118000, true);

-- An imported opening balance (no GST, flagged exclusive) as the student's first payment: the
-- case that used to add 18% to every later payment.
insert into public.students (name, phone, course, batch, total, paid)
values ('GI Imported', '9000000601', 'GI With GST', 'B1', 300000, 0);
select set_config('app.atomic_payment_rpc', 'on', true);
insert into public.payments (student_id, student_register_id, method, amount, payment_date, gst_rate, cgst, sgst, gst_inclusive)
select id, register_id, 'Other', 200000, current_date - 30, 0, 0, 0, false from public.students where name = 'GI Imported';
select set_config('app.atomic_payment_rpc', '', true);

-- ── Methods ──────────────────────────────────────────────────────────────────
select is(public.normalize_payment_method(' online   TRANSFER '), 'Bank Transfer', 'legacy spellings fold into Bank Transfer');
select is(public.normalize_payment_method('Initial Payment'), 'Other', 'the old enrolment label becomes Other');
select is(public.normalize_payment_method('barter'), null, 'unknown methods are not accepted');
select throws_ok($$ insert into public.payments (student_id, student_register_id, method, amount, payment_date)
  select id, register_id, 'Barter', 100, current_date from public.students where name = 'GI Imported' $$,
  '23514', null, 'the table only stores methods from the list');

-- ── Payments never add GST on top of the balance ────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005b1","role":"authenticated"}', true);
select lives_ok($$ select public.record_payment_idempotent('gi-pay-1', repeat('1', 64),
  (select register_id from public.students where name = 'GI Imported'), 100000, 'neft', current_date, null, null, null, 'gi-code-0001') $$,
  'a moderator collects the last 1,000 of the balance');
select throws_ok($$ select public.record_payment_idempotent('gi-pay-2', repeat('2', 64),
  (select register_id from public.students where name = 'GI Imported'), 100, 'Barter', current_date, null, null, null, 'gi-code-0002') $$,
  '22023', 'INVALID_PAYMENT_METHOD', 'an unknown method is rejected');
reset role;

select results_eq(
  $$ select method, amount, grand_total, taxable_value, cgst + sgst, gst_inclusive
       from public.payments p join public.students s on s.id = p.student_id
      where s.name = 'GI Imported' and p.amount = 100000 $$,
  $$ values ('Bank Transfer'::text, 100000::bigint, 100000::bigint, 84746::bigint, 15254::bigint, true) $$,
  'the invoice total equals the amount paid: GST comes out of it, never on top');
select is((select paid = total from public.students where name = 'GI Imported'), true,
  'the student is fully paid once the balance is collected');

-- ── Enrolment ────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005c1","role":"authenticated"}', true);
select lives_ok($$ select public.create_student_with_payment(
  '{"name":"GI Staff Excl","phone":"9","course":"GI Before GST","batch":"B","total":"0"}'::jsonb, 0, null, 'gi-code-0003') $$,
  'staff enrol into a course priced before GST');
select lives_ok($$ select public.create_student_with_payment(
  '{"name":"GI Staff Incl","phone":"9","course":"GI With GST","batch":"B","total":"0"}'::jsonb, 0, null, 'gi-code-0004') $$,
  'staff enrol into a course priced with GST');
reset role;
select is((select total from public.students where name = 'GI Staff Excl'), 118000::bigint,
  'a course priced before GST: the student owes the fee plus GST');
select is((select total from public.students where name = 'GI Staff Incl'), 118000::bigint,
  'a course priced with GST: the student owes the fee');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a1","role":"authenticated"}', true);
select lives_ok($$ select public.create_student_with_payment(
  '{"name":"GI Admin Enrol","phone":"9","course":"GI With GST","batch":"B","total":"118000","payment_method":"UPI"}'::jsonb,
  18000, null, 'gi-code-0005') $$,
  'an admin enrols with a first payment by UPI');
select lives_ok($$ select public.create_student_with_payment(
  '{"name":"GI Old Client","phone":"9","course":"GI With GST","batch":"B","total":"118000"}'::jsonb,
  1000, null, 'gi-code-0006') $$,
  'an older client that sends no method still enrols');
reset role;
select results_eq(
  $$ select s.name, p.method, p.grand_total = p.amount from public.payments p join public.students s on s.id = p.student_id
      where s.name in ('GI Admin Enrol', 'GI Old Client') order by s.name $$,
  $$ values ('GI Admin Enrol'::text, 'UPI'::text, true), ('GI Old Client'::text, 'Other'::text, true) $$,
  'the first payment keeps the chosen method (Other when none was sent)');
select is((select count(*)::int from public.payments where method not in ('UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other')), 0,
  'no stored payment uses a method outside the list');

select * from finish();
rollback;
