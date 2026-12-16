-- The public verification page shows the invoice as it was printed.
--
-- public_verify_document stays as it is (name, course, date, number and amount). This returns the rest of what
-- the printed invoice carries, mobile number, student ID, payment details and balance included, to anyone who
-- holds the invoice's random verification code. Only an active code of a live (not cancelled) invoice answers;
-- everything else is null, exactly like an unknown code. No signature image is returned.

create function public.public_verify_invoice(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with document as (
    select p.*
    from public.verifiable_documents as vd
    join public.payments as p on p.id::text = vd.reference_id
    where btrim(coalesce(p_code, '')) ~ '^[A-Za-z0-9_-]{6,128}$'
      and vd.verification_code = btrim(p_code)
      and vd.doc_type = 'invoice'
      and vd.status = 'active'
      and vd.revoked_at is null
      and p.cancelled_at is null
      and p.payment_date is not null
  )
  select jsonb_build_object(
    'payment', jsonb_build_object(
      'id', d.id, 'invoice', d.invoice, 'amount', d.amount, 'payment_date', d.payment_date, 'method', d.method,
      'transaction_id', d.transaction_id, 'payment_type', d.payment_type, 'gst_inclusive', d.gst_inclusive,
      'gst_rate', d.gst_rate, 'taxable_value', d.taxable_value, 'cgst', d.cgst, 'sgst', d.sgst,
      'grand_total', d.grand_total
    ),
    'student', jsonb_build_object(
      'register_id', s.register_id, 'name', s.name, 'phone', s.phone, 'course', s.course
    ),
    -- What was still due after this payment: the fee less every live payment up to and including this one, in
    -- the order the signed-in invoice screen counts them.
    'balance_after', greatest(0, s.total - (
      select coalesce(sum(l.amount), 0)
      from public.payments as l
      where l.student_id = d.student_id
        and l.cancelled_at is null
        and (l.payment_date, coalesce(l.instance_number, 0), l.created_at, l.id::text)
          <= (d.payment_date, coalesce(d.instance_number, 0), d.created_at, d.id::text)
    )),
    'gstin', (select nullif(btrim(g.gstin), '') from public.gst_settings as g where g.id = 'default'),
    'current_gst_rate', coalesce(
      (select case when g.enabled then g.rate else 0 end from public.gst_settings as g where g.id = 'default'), 0
    )
  )
  from document as d
  join public.students as s on s.id = d.student_id;
$$;

comment on function public.public_verify_invoice(text) is
  'The printed contents of one invoice, looked up by its exact verification code. Null when the code does not verify.';

revoke all on function public.public_verify_invoice(text) from public, anon, authenticated;
grant execute on function public.public_verify_invoice(text) to anon, authenticated;
