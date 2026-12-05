-- ══════════════════════════════════════════════════════════════════════════
-- Migration: fees are GST-inclusive, and one list of payment methods (2026-12-05)
--
--   GST: a student's total is what they pay, GST included, and every payment takes GST out of the
--   amount received. Before, record_payment copied the GST treatment from the student's first
--   payment (or the course), so a course priced "before GST" (or a student whose first payment
--   was an imported opening balance) had 18% added on top of the remaining balance: a balance of
--   1,000 produced an invoice of 1,180. Staff enrolling into a course priced before GST now get
--   the fee plus GST as the student's total. Past invoices keep their stored amounts.
--
--   Methods: UPI, Bank Transfer, Cash, Card, Cheque, and Other (imported opening balances).
--   Common spellings are folded in (Online Transfer and NEFT become Bank Transfer); anything else
--   is rejected. The enrolment form now sends the method of the first payment instead of the
--   made-up "Initial Payment".
-- ══════════════════════════════════════════════════════════════════════════

create or replace function public.normalize_payment_method(p_method text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case lower(regexp_replace(btrim(coalesce(p_method, '')), '\s+', ' ', 'g'))
    when 'upi' then 'UPI'
    when 'gpay' then 'UPI'
    when 'google pay' then 'UPI'
    when 'phonepe' then 'UPI'
    when 'paytm' then 'UPI'
    when 'qr' then 'UPI'
    when 'bank transfer' then 'Bank Transfer'
    when 'online transfer' then 'Bank Transfer'
    when 'online' then 'Bank Transfer'
    when 'neft' then 'Bank Transfer'
    when 'rtgs' then 'Bank Transfer'
    when 'imps' then 'Bank Transfer'
    when 'cash' then 'Cash'
    when 'card' then 'Card'
    when 'debit card' then 'Card'
    when 'credit card' then 'Card'
    when 'pos' then 'Card'
    when 'cheque' then 'Cheque'
    when 'check' then 'Cheque'
    when 'dd' then 'Cheque'
    when 'demand draft' then 'Cheque'
    when 'other' then 'Other'
    when 'initial payment' then 'Other'
    else null
  end
$function$;

revoke all on function public.normalize_payment_method(text) from public, anon;
grant execute on function public.normalize_payment_method(text) to authenticated, service_role;

-- Stored methods are already canonical (UPI, Cash, Other in production); fold any stragglers first.
update public.payments
   set method = coalesce(public.normalize_payment_method(method), 'Other')
 where method is distinct from coalesce(public.normalize_payment_method(method), 'Other');

alter table public.payments
  add constraint payments_method_check
  check (method in ('UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other'));

CREATE OR REPLACE FUNCTION public.create_student_with_payment(p_student jsonb, p_initial_payment_amount bigint, p_initial_payment_date date, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student public.students%rowtype;
  v_payment jsonb := null;
  v_role text;
  v_course_name text;
  v_course_fee bigint;
  v_course_inclusive boolean;
  v_rate numeric := 0;
  v_cgst bigint;
  v_sgst bigint;
  v_total bigint;
  v_method text;
begin
  select p.role into v_role from public.profiles p where p.id = (select auth.uid()) and p.disabled_at is null;
  if (select auth.uid()) is null or v_role is null or v_role not in ('admin', 'moderator', 'staff') then
    raise exception 'Not authorized to create students' using errcode = '42501';
  end if;

  select c.name, c.fee, c.gst_inclusive into v_course_name, v_course_fee, v_course_inclusive
    from public.courses c
   where lower(btrim(c.name)) = lower(btrim(coalesce(p_student->>'course', '')))
   order by c.id
   limit 1;
  if v_course_name is null then
    raise exception 'COURSE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_role = 'staff' and not public.can_access_course_name(v_course_name) then
    raise exception 'You are not assigned to this course' using errcode = '42501';
  end if;

  if v_role = 'staff' then
    -- A student's total is what they pay, GST included. A course priced before GST adds it here.
    v_total := v_course_fee;
    if not coalesce(v_course_inclusive, false) then
      select case when g.enabled then g.rate else 0 end into v_rate
        from public.gst_settings g where g.id = 'default';
      select t.cgst, t.sgst into v_cgst, v_sgst
        from public.compute_payment_tax(v_course_fee, coalesce(v_rate, 0), false) t;
      v_total := v_course_fee + v_cgst + v_sgst;
    end if;
  else
    begin
      v_total := nullif(p_student->>'total', '')::bigint;
    exception when others then
      v_total := null;
    end;
  end if;
  if v_total is null or v_total <= 0 then
    raise exception 'FEE_REQUIRED' using errcode = '22023';
  end if;

  if p_initial_payment_amount is null or p_initial_payment_amount < 0 then
    raise exception 'Invalid initial payment' using errcode = '22023';
  end if;
  if p_initial_payment_amount > 0 and v_role not in ('admin', 'moderator') then
    raise exception 'Only admins and moderators can record payments' using errcode = '42501';
  end if;
  -- Older clients did not send a method; their first payment is filed under Other.
  v_method := coalesce(nullif(btrim(coalesce(p_student->>'payment_method', '')), ''), 'Other');

  insert into public.students (
    name, phone, course, batch, total, paid, status, gender, dob, alt_phone,
    marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
  ) values (
    p_student->>'name', p_student->>'phone', v_course_name, p_student->>'batch',
    v_total, 0, 'Pending', nullif(p_student->>'gender',''),
    nullif(p_student->>'dob','')::date, nullif(p_student->>'alt_phone',''),
    nullif(p_student->>'marital_status',''), nullif(p_student->>'email',''),
    nullif(p_student->>'country',''), nullif(p_student->>'state',''),
    nullif(p_student->>'city',''), nullif(p_student->>'area',''),
    nullif(p_student->>'lead_source',''), nullif(p_student->>'comments',''),
    coalesce(array(select jsonb_array_elements_text(coalesce(p_student->'knowledge_tags','[]'::jsonb))), array[]::text[])
  ) returning * into v_student;

  if p_initial_payment_amount > 0 then
    if p_initial_payment_amount > v_student.total then
      raise exception 'INITIAL_PAYMENT_EXCEEDS_TOTAL' using errcode = 'P0001';
    end if;
    v_payment := public.record_payment(
      v_student.register_id, p_initial_payment_amount, v_method,
      coalesce(p_initial_payment_date, public.india_today()), null, null, null::text, p_verification_code
    );
    select * into v_student from public.students where id = v_student.id;
  end if;

  return jsonb_build_object('student', to_jsonb(v_student), 'initial_payment', v_payment);
end
$function$;

CREATE OR REPLACE FUNCTION public.record_payment(p_student_register_id integer, p_amount bigint, p_method text, p_payment_date date, p_transaction_id text, p_custom_note text, p_payment_type text, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student public.students%rowtype;
  v_payment public.payments%rowtype;
  v_rate numeric := 0;
  v_inclusive boolean;
  v_cgst bigint;
  v_sgst bigint;
  v_instance integer;
  v_type text := nullif(btrim(p_payment_type), '');
  v_date date := coalesce(p_payment_date, public.india_today());
  v_method text := public.normalize_payment_method(p_method);
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.role in ('admin', 'moderator') and p.disabled_at is null
  ) then raise exception 'Only admins and moderators can record payments' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amounts must be positive' using errcode = '22023';
  end if;
  if v_date > public.india_today() then
    raise exception 'PAYMENT_DATE_IN_FUTURE' using errcode = '22023';
  end if;
  if v_type is not null and length(v_type) > 100 then
    raise exception 'Payment type is too long' using errcode = '22023';
  end if;
  if v_method is null then
    raise exception 'INVALID_PAYMENT_METHOD' using errcode = '22023';
  end if;

  -- Row lock serialises concurrent payments (and cancellations) for the same student.
  select * into v_student from public.students
   where register_id = p_student_register_id for update;
  if not found then raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_amount > v_student.total - v_student.paid then
    raise exception 'PAYMENT_EXCEEDS_BALANCE' using errcode = 'P0001';
  end if;

  select case when g.enabled then g.rate else 0 end into v_rate
    from public.gst_settings g where g.id = 'default';
  v_rate := coalesce(v_rate, 0);

  -- The amount is the money received and the balance already includes GST, so GST is always
  -- taken out of the amount, never added on top of it.
  v_inclusive := true;
  select t.cgst, t.sgst into v_cgst, v_sgst from public.compute_payment_tax(p_amount, v_rate, v_inclusive) t;

  select count(*)::integer + 1 into v_instance
    from public.payments p where p.student_id = v_student.id and p.cancelled_at is null;
  v_type := coalesce(v_type, public.ordinal_label(v_instance) || ' Part Fees Payment');

  perform set_config('app.atomic_payment_rpc', 'on', true);
  insert into public.payments (
    student_id, student_register_id, method, amount, payment_date, transaction_id, custom_note,
    gst_rate, cgst, sgst, gst_inclusive, payment_type, instance_number
  ) values (
    v_student.id, v_student.register_id, v_method, p_amount, v_date, p_transaction_id, p_custom_note,
    v_rate, v_cgst, v_sgst, v_inclusive, v_type, v_instance
  ) returning * into v_payment;

  select * into v_student from public.students where id = v_student.id;

  insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
  values ('invoice', v_payment.id, p_verification_code, 'active');

  return jsonb_build_object('payment', to_jsonb(v_payment), 'student', to_jsonb(v_student),
    'verification_code', p_verification_code);
end
$function$;
