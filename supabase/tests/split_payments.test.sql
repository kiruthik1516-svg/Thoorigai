-- Regression tests for 20261230120000_split_payments: one payment made in several ways.
begin;
select plan(72);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000007a1', 'sp-admin@example.test', '{"role":"admin"}', '{"full_name":"SP Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007b1', 'sp-mod@example.test', '{"role":"moderator"}', '{"full_name":"SP Mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000007c1', 'sp-staff@example.test', '{"role":"staff"}', '{"full_name":"SP Staff"}', 'authenticated', 'authenticated');

insert into public.courses (id, name, fee, gst_inclusive) values ('sp-a', 'SP Course', 2000000, true);
insert into public.gst_settings (id, rate, enabled) values ('default', 18, true)
on conflict (id) do update set rate = 18, enabled = true;
insert into public.students (name, phone, course, batch, total, paid)
values ('Split Student', '9000000801', 'SP Course', 'B1', 2000000, 0),
       ('Mod Student', '9000000802', 'SP Course', 'B1', 2000000, 0);

-- ── Every payment has its part, however it was written ────────────────────────
select is((select count(*)::int from public.payments p where not exists (select 1 from public.payment_parts pp where pp.payment_id = p.id)), 0,
  'no payment is without a part (seed rows included)');
insert into public.payments (student_id, student_register_id, method, amount, payment_date, transaction_id)
select id, register_id, 'Cheque', 50000, current_date, ' CHQ-77 ' from public.students where name = 'Mod Student';
select results_eq(
  $$ select pp.position::int, pp.method, pp.amount, pp.transaction_id
       from public.payment_parts pp join public.payments p on p.id = pp.payment_id where p.amount = 50000 $$,
  $$ values (1, 'Cheque'::text, 50000::bigint, 'CHQ-77'::text) $$,
  'a payment inserted without parts (a seed, a manual insert) gets its single part');
select lives_ok($$ set constraints all immediate $$, 'and the rule holds when it is checked');
set constraints all deferred;

-- ── An admin splits a payment ─────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);

select lives_ok(
  $$ select public.record_payment_idempotent('sp-1', repeat('1', 64),
       (select register_id from public.students where name = 'Split Student'),
       600000, 'Split', current_date, null, null, null, 'sp-code-0001',
       '[{"method":"Cash","amount":300000},{"method":"UPI","amount":300000,"transaction_id":" UTR-900 "}]'::jsonb) $$,
  '6,000 as 3,000 cash and 3,000 UPI is recorded');
select lives_ok(
  $$ select public.record_payment_idempotent('sp-2', repeat('2', 64),
       (select register_id from public.students where name = 'Split Student'),
       100000, 'Cash', current_date, 'R-1', null, null, 'sp-code-0002') $$,
  'a payment without parts is recorded as before (the old call shape)');
select lives_ok(
  $$ select public.record_payment_idempotent('sp-3', repeat('3', 64),
       (select register_id from public.students where name = 'Split Student'),
       100000, 'Split', current_date, 'IGNORED', null, null, 'sp-code-0003',
       '[{"method":"GPay","amount":100000,"transaction_id":"ONE"}]'::jsonb) $$,
  'one explicit part is accepted (GPay is read as UPI)');
select lives_ok(
  $$ select public.record_payment_idempotent('sp-4', repeat('4', 64),
       (select register_id from public.students where name = 'Split Student'),
       200000, 'UPI', current_date, null, null, null, 'sp-code-0004',
       '[{"method":"UPI","amount":120000,"transaction_id":"U1"},{"method":"online transfer","amount":80000,"transaction_id":"U2"}]'::jsonb) $$,
  'two transfers with two references are accepted');
reset role;

select is((select count(*)::int from public.payments where student_register_id = (select register_id from public.students where name = 'Split Student')), 4,
  'four payments, so four invoices (a split is not two invoices)');
select results_eq(
  $$ select p.method, p.transaction_id, p.amount, p.instance_number, p.payment_type from public.payments p where p.amount = 600000 $$,
  $$ values ('Split'::text, null::text, 600000::bigint, 1, '1st Part Fees Payment'::text) $$,
  'the payment reads Split, keeps no single reference, and is one instalment');
select results_eq(
  $$ select pp.position::int, pp.method, pp.amount, pp.transaction_id
       from public.payment_parts pp join public.payments p on p.id = pp.payment_id where p.amount = 600000 order by pp.position $$,
  $$ values (1, 'Cash'::text, 300000::bigint, null::text), (2, 'UPI'::text, 300000::bigint, 'UTR-900'::text) $$,
  'its parts are the cash and the UPI, each with its own reference');
select results_eq(
  $$ select p.cgst, p.sgst, p.gst_inclusive, p.grand_total from public.payments p where p.amount = 600000 $$,
  $$ select t.cgst, t.sgst, true, 600000::bigint from public.compute_payment_tax(600000, 18, true) t $$,
  'GST is worked out on the whole 6,000, not per part');
select results_eq(
  $$ select p.method, p.transaction_id from public.payments p where p.amount = 100000 and p.payment_type = '2nd Part Fees Payment' $$,
  $$ values ('Cash'::text, 'R-1'::text) $$,
  'a payment without parts keeps its method and reference');
select results_eq(
  $$ select pp.method, pp.amount, pp.transaction_id from public.payment_parts pp join public.payments p on p.id = pp.payment_id
      where p.payment_type = '2nd Part Fees Payment' $$,
  $$ values ('Cash'::text, 100000::bigint, 'R-1'::text) $$,
  'and gets its single part');
select results_eq(
  $$ select p.method, p.transaction_id from public.payments p where p.payment_type = '3rd Part Fees Payment' $$,
  $$ values ('UPI'::text, 'ONE'::text) $$,
  'one explicit part decides the method and reference (the method and reference sent beside it are ignored)');
select results_eq(
  $$ select p.method, p.transaction_id from public.payments p where p.payment_type = '4th Part Fees Payment' $$,
  $$ values ('Split'::text, null::text) $$,
  'the same method twice is still a split');
select results_eq(
  $$ select pp.method, pp.amount, pp.transaction_id from public.payment_parts pp join public.payments p on p.id = pp.payment_id
      where p.payment_type = '4th Part Fees Payment' order by pp.position $$,
  $$ values ('UPI'::text, 120000::bigint, 'U1'::text), ('Bank Transfer'::text, 80000::bigint, 'U2'::text) $$,
  'each part keeps its own reference and common spellings are folded');
select is((select paid from public.students where name = 'Split Student'), 1000000::bigint,
  'the student has paid the whole amount of every payment, however it was made');
select is((select count(*)::int from public.audit_log a
             where a.table_name = 'payment_parts' and a.action = 'insert'
               and a.new_values ->> 'payment_id' in (select p.id from public.payments p
                                                      where p.student_register_id = (select register_id from public.students where name = 'Split Student'))), 6,
  'every part of those payments is audited');

-- ── The response and the replay ───────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select is(
  (select jsonb_array_length(public.record_payment_idempotent('sp-1', repeat('1', 64),
     (select register_id from public.students where name = 'Split Student'),
     600000, 'Split', current_date, null, null, null, 'sp-code-0001',
     '[{"method":"Cash","amount":300000},{"method":"UPI","amount":300000,"transaction_id":" UTR-900 "}]'::jsonb) -> 'parts')),
  2, 'replaying the same request returns the original payment with its two parts');
select is((select count(*)::int from public.payments where amount = 600000), 1, 'and records nothing twice');

-- ── What is refused ───────────────────────────────────────────────────────────
select throws_like(
  $$ select public.record_payment_idempotent('sp-5', repeat('5', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0005',
       '[{"method":"Cash","amount":300000},{"method":"UPI","amount":200000}]'::jsonb) $$,
  'PAYMENT_PARTS_MISMATCH%', 'parts that add up to less than the payment are refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-6', repeat('6', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0006',
       '[{"method":"Cash","amount":400000},{"method":"UPI","amount":300000}]'::jsonb) $$,
  'PAYMENT_PARTS_MISMATCH%', 'and so are parts that add up to more');
select throws_like(
  $$ select public.record_payment_idempotent('sp-7', repeat('7', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0007',
       '[{"method":"Cash","amount":100000},{"method":"Cash","amount":100000},{"method":"Cash","amount":100000},{"method":"Cash","amount":100000},{"method":"Cash","amount":100000},{"method":"Cash","amount":100000}]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'more than five parts are refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-8', repeat('8', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0008', '[]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'an empty list is refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-9', repeat('9', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0009',
       '{"method":"Cash","amount":600000}'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'a single object instead of a list is refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-10', repeat('a', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0010',
       '[{"method":"Cash","amount":600001},{"method":"UPI","amount":-1}]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'a negative part cannot balance a bigger one');
select throws_like(
  $$ select public.record_payment_idempotent('sp-11', repeat('b', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0011',
       '[{"method":"Cash","amount":0},{"method":"UPI","amount":600000}]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'a part of zero is refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-12', repeat('c', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0012',
       '[{"method":"Cash","amount":300000.5},{"method":"UPI","amount":299999.5}]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'amounts are whole paise');
select throws_like(
  $$ select public.record_payment_idempotent('sp-13', repeat('d', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0013',
       '[{"method":"Cash","amount":"300000"},{"method":"UPI","amount":300000}]'::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'an amount must be a number, not text');
select throws_like(
  $$ select public.record_payment_idempotent('sp-14', repeat('e', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0014',
       '[{"method":"Cash","amount":300000},{"method":"Bitcoin","amount":300000}]'::jsonb) $$,
  'INVALID_PAYMENT_METHOD%', 'an unknown method is refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-15', repeat('f', 64),
       (select register_id from public.students where name = 'Split Student'), 600000, 'UPI', current_date, null, null, null, 'sp-code-0015',
       '[{"method":"Split","amount":300000},{"method":"UPI","amount":300000}]'::jsonb) $$,
  'INVALID_PAYMENT_METHOD%', 'a part cannot itself be a split');
select throws_like(
  $$ select public.record_payment_idempotent('sp-16', repeat('1', 63) || '2', (select register_id from public.students where name = 'Split Student'),
       600000, 'UPI', current_date, null, null, null, 'sp-code-0016',
       ('[{"method":"Cash","amount":300000,"transaction_id":"' || repeat('x', 101) || '"},{"method":"UPI","amount":300000}]')::jsonb) $$,
  'INVALID_PAYMENT_PARTS%', 'a reference over 100 characters is refused');
select throws_like(
  $$ select public.record_payment_idempotent('sp-17', repeat('1', 62) || '33', (select register_id from public.students where name = 'Split Student'),
       100000, 'Split', current_date, null, null, null, 'sp-code-0017') $$,
  'INVALID_PAYMENT_METHOD%', 'Split is not a method you can pick without saying how it was split');
select throws_like(
  $$ select public.record_payment_idempotent('sp-18', repeat('1', 62) || '44', (select register_id from public.students where name = 'Split Student'),
       1500000, 'UPI', current_date, null, null, null, 'sp-code-0018',
       '[{"method":"Cash","amount":750000},{"method":"UPI","amount":750000}]'::jsonb) $$,
  'PAYMENT_EXCEEDS_BALANCE%', 'a split cannot take more than the balance');
select is((select count(*)::int from public.payments where student_register_id = (select register_id from public.students where name = 'Split Student')), 4,
  'none of the refused payments left anything behind');

-- ── Enrolment: the first payment may be split too ────────────────────────────
select lives_ok(
  $$ select public.create_student_with_payment_idempotent('sp-e1', repeat('7', 64),
       '{"name":"Enrol Split","phone":"9000000803","course":"SP Course","batch":"B1","total":"2000000",
         "payment_parts":[{"method":"Cash","amount":300000},{"method":"UPI","amount":200000,"transaction_id":"E-1"}]}'::jsonb,
       500000, current_date, 'sp-code-0030') $$,
  'a student is enrolled with a first payment of 3,000 cash and 2,000 UPI');
select throws_like(
  $$ select public.create_student_with_payment_idempotent('sp-e2', repeat('8', 64),
       '{"name":"Enrol Mismatch","phone":"9000000804","course":"SP Course","batch":"B1","total":"2000000",
         "payment_parts":[{"method":"Cash","amount":300000},{"method":"UPI","amount":100000}]}'::jsonb,
       500000, current_date, 'sp-code-0031') $$,
  'PAYMENT_PARTS_MISMATCH%', 'first-payment parts that do not add up are refused');
reset role;
select results_eq(
  $$ select p.method, p.amount, p.transaction_id, (select count(*)::int from public.payment_parts pp where pp.payment_id = p.id)
       from public.payments p join public.students s on s.id = p.student_id where s.name = 'Enrol Split' $$,
  $$ values ('Split'::text, 500000::bigint, null::text, 2) $$,
  'the first payment is one Split payment with two parts');
select is((select paid from public.students where name = 'Enrol Split'), 500000::bigint, 'and the student has paid all of it');
select is((select count(*)::int from public.students where name = 'Enrol Mismatch'), 0,
  'the refused enrolment created no student');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007c1","role":"authenticated"}', true);
select throws_ok(
  $$ select public.create_student_with_payment_idempotent('sp-e3', repeat('9', 64),
       '{"name":"Enrol Staff","phone":"9000000805","course":"SP Course","batch":"B1","total":"2000000",
         "payment_parts":[{"method":"Cash","amount":300000},{"method":"UPI","amount":200000}]}'::jsonb,
       500000, current_date, 'sp-code-0032') $$,
  '42501', null, 'staff cannot enrol a student with a first payment');

-- ── Who may do what ───────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007b1","role":"authenticated"}', true);
select lives_ok(
  $$ select public.record_payment_idempotent('sp-19', repeat('1', 62) || '55', (select register_id from public.students where name = 'Mod Student'),
       400000, 'UPI', current_date, null, null, null, 'sp-code-0019',
       '[{"method":"Cash","amount":150000},{"method":"Card","amount":250000}]'::jsonb) $$,
  'a moderator records a split payment too');
select ok((select count(*) from public.payment_parts) >= 8, 'a moderator reads the parts');
select throws_ok($$ insert into public.payment_parts (payment_id, position, method, amount)
  select id, 9, 'Cash', 1 from public.payments limit 1 $$, '42501', null, 'nobody signed in writes parts directly (insert)');
select throws_ok($$ update public.payment_parts set amount = amount + 1 $$, '42501', null, 'nor changes them');
select throws_ok($$ delete from public.payment_parts $$, '42501', null, 'nor deletes them');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007c1","role":"authenticated"}', true);
select is((select count(*)::int from public.payment_parts), 0, 'staff see no parts');
select throws_ok(
  $$ select public.record_payment_idempotent('sp-20', repeat('1', 62) || '66', (select register_id from public.students where name = 'Mod Student'),
       100000, 'UPI', current_date, null, null, null, 'sp-code-0020',
       '[{"method":"Cash","amount":50000},{"method":"UPI","amount":50000}]'::jsonb) $$,
  '42501', null, 'and cannot record a split payment');

-- ── The public invoice page shows how it was paid ─────────────────────────────
reset role;
set local role anon;
select is(jsonb_array_length(public.public_verify_invoice('sp-code-0001') -> 'payment' -> 'payment_parts'), 2,
  'the public invoice carries both parts of the split payment');
select results_eq(
  $$ select e ->> 'method', (e ->> 'amount')::bigint
       from jsonb_array_elements(public.public_verify_invoice('sp-code-0001') -> 'payment' -> 'payment_parts') e $$,
  $$ values ('Cash'::text, 300000::bigint), ('UPI'::text, 300000::bigint) $$,
  'each with its method and amount');
select ok(
  not (public.public_verify_invoice('sp-code-0001') -> 'payment' -> 'payment_parts' -> 1) ? 'transaction_id'
  and (public.public_verify_invoice('sp-code-0001') -> 'payment' ->> 'transaction_id') is null,
  'but no reference: the UTR of a part is not public');
select results_eq(
  $$ select e ->> 'method', (e ->> 'amount')::bigint
       from jsonb_array_elements(public.public_verify_invoice('sp-code-0002') -> 'payment' -> 'payment_parts') e $$,
  $$ values ('Cash'::text, 100000::bigint) $$,
  'a payment made one way shows its one part');
select is(public.public_verify_invoice('sp-code-0001') -> 'payment' ->> 'method', 'Split',
  'and the payment itself reads Split');
reset role;
set local role authenticated;

-- ── Cancelling a split payment ────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","role":"authenticated"}', true);
select lives_ok($$ select public.admin_cancel_payment((select id from public.payments where amount = 600000), 'Entered in error') $$,
  'an admin cancels the split payment');
reset role;
select is((select paid from public.students where name = 'Split Student'), 400000::bigint,
  'the whole 6,000 stops counting, cash and UPI together');
select is((select count(*)::int from public.payment_parts pp join public.payments p on p.id = pp.payment_id where p.amount = 600000), 2,
  'its parts stay as the record of how it was paid');

-- ── The sum rule cannot be broken, whoever writes ─────────────────────────────
select throws_like($$ do $t$ begin
    delete from public.payment_parts where payment_id = (select id from public.payments where amount = 200000) and position = 2;
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISMATCH%', 'taking a part away makes the parts fall short of the payment');
select throws_like($$ do $t$ begin
    update public.payment_parts set amount = amount + 1
     where payment_id = (select id from public.payments where amount = 200000) and position = 1;
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISMATCH%', 'changing a part breaks the total');
select throws_like($$ do $t$ begin
    update public.payments set amount = amount + 1 where amount = 200000;
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISMATCH%', 'changing the amount of a split payment breaks the total');
select throws_like($$ do $t$ begin
    update public.payments set method = 'UPI' where amount = 200000;
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISMATCH%', 'a payment of several parts cannot claim a single method');
select throws_like($$ do $t$ begin
    update public.payments set method = 'Split' where amount = 100000 and payment_type = '2nd Part Fees Payment';
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISMATCH%', 'nor a single part claim to be a split');
select throws_like($$ do $t$ begin
    perform set_config('app.payment_parts', 'explicit', true);
    insert into public.payments (student_id, student_register_id, method, amount, payment_date)
    select id, register_id, 'UPI', 1000, current_date from public.students where name = 'Mod Student';
    set constraints all immediate;
  end $t$ $$, 'PAYMENT_PARTS_MISSING%', 'a payment that says it brings its own parts must bring them');
select throws_ok($$ insert into public.payment_parts (payment_id, position, method, amount)
  select id, 1, 'UPI', 1 from public.payments where amount = 200000 $$, '23505', null, 'two parts cannot share a position');
select throws_ok($$ insert into public.payment_parts (payment_id, position, method, amount)
  select id, 3, 'Split', 1 from public.payments where amount = 200000 $$, '23514', null, 'a part cannot be a split');
select throws_ok($$ insert into public.payment_parts (payment_id, position, method, amount)
  select id, 3, 'UPI', 0 from public.payments where amount = 200000 $$, '23514', null, 'a part cannot be zero');
select throws_ok($$ insert into public.payment_parts (payment_id, position, method, amount, transaction_id)
  select id, 3, 'UPI', 1, '   ' from public.payments where amount = 200000 $$, '23514', null, 'a blank reference is refused (record_payment stores it as no reference)');

-- ── Fixing a one-part payment by hand keeps its part in step ──────────────────
select lives_ok($$ update public.payments set method = 'Bank Transfer', transaction_id = ' NEFT-1 ', amount = 90000
  where amount = 100000 and payment_type = '2nd Part Fees Payment' $$, 'a one-part payment is corrected in the SQL editor');
select results_eq(
  $$ select pp.method, pp.amount, pp.transaction_id from public.payment_parts pp join public.payments p on p.id = pp.payment_id where p.amount = 90000 $$,
  $$ values ('Bank Transfer'::text, 90000::bigint, 'NEFT-1'::text) $$,
  'and its part followed the correction');
select lives_ok($$ set constraints all immediate $$, 'with every payment still adding up');

-- ── Deleting a payment takes its parts with it ────────────────────────────────
select lives_ok($$ delete from public.payments where amount = 50000 $$, 'a payment can still be deleted');
select is((select count(*)::int from public.payment_parts where amount = 50000), 0, 'and its part is gone with it');
select lives_ok($$ set constraints all immediate $$, 'leaving nothing unbalanced behind');

select * from finish();
rollback;
