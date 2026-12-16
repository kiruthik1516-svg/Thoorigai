-- Tests for 20261226120000_public_verify_invoice: what an invoice's verification code reveals.
begin;
select plan(8);

insert into public.students (id, name, phone, course, batch, total, paid)
values ('00000000-0000-4000-8000-00000000d001', 'Invoice Student', '9000000002', 'Full Stack Development', 'B1', 1000000, 0);

-- The database gives payments their IDs and invoice numbers, so the rows are found again by date.
select set_config('app.atomic_payment_rpc', 'on', true);
insert into public.payments (student_id, student_register_id, method, amount, payment_date)
select s.id, s.register_id, 'UPI', v.amount, v.paid_on
from public.students as s
cross join (values (300000, date '2026-06-01'), (200000, date '2026-07-01'), (100000, date '2026-08-01'))
  as v(amount, paid_on)
where s.id = '00000000-0000-4000-8000-00000000d001';
select set_config('app.atomic_payment_rpc', '', true);

delete from public.verifiable_documents as vd using public.payments as p
where vd.doc_type = 'invoice' and vd.reference_id = p.id::text
  and p.student_id = '00000000-0000-4000-8000-00000000d001';

insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
select 'invoice', p.id::text, v.code, 'active'
from public.payments as p
join (values ('invoice-code-two', date '2026-07-01'), ('invoice-code-three', date '2026-08-01')) as v(code, paid_on)
  on p.payment_date = v.paid_on
where p.student_id = '00000000-0000-4000-8000-00000000d001';

select is(
  public.public_verify_invoice('invoice-code-two') -> 'student' ->> 'phone',
  '9000000002',
  'a valid code shows the mobile number printed on the invoice'
);

select is(
  public.public_verify_invoice('invoice-code-two') -> 'payment' ->> 'invoice',
  (select invoice from public.payments
   where student_id = '00000000-0000-4000-8000-00000000d001' and payment_date = date '2026-07-01'),
  'a valid code shows its own invoice'
);

select is(
  (public.public_verify_invoice('invoice-code-two') ->> 'balance_after')::bigint,
  500000::bigint,
  'the balance is what was due after this payment, not counting later ones'
);

select is(
  public.public_verify_invoice('invoice-code-unknown'),
  null::jsonb,
  'an unknown code reveals nothing'
);

select is(
  public.public_verify_invoice('bad code!'),
  null::jsonb,
  'a malformed code reveals nothing'
);

update public.verifiable_documents set revoked_at = now(), status = 'revoked'
where verification_code = 'invoice-code-two';

select is(
  public.public_verify_invoice('invoice-code-two'),
  null::jsonb,
  'a revoked code reveals nothing'
);

select set_config('app.atomic_payment_rpc', 'on', true);
update public.payments set cancelled_at = now(), cancel_reason = 'Test' where student_id = '00000000-0000-4000-8000-00000000d001' and payment_date = date '2026-08-01';
select set_config('app.atomic_payment_rpc', '', true);

select is(
  public.public_verify_invoice('invoice-code-three'),
  null::jsonb,
  'a cancelled invoice reveals nothing'
);

select is(
  (select count(*)::integer from information_schema.routine_privileges
   where routine_schema = 'public' and routine_name = 'public_verify_invoice'
     and grantee in ('anon', 'authenticated') and privilege_type = 'EXECUTE'),
  2,
  'anon and authenticated can execute it'
);

select * from finish();
rollback;
