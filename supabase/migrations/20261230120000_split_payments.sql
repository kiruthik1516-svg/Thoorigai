-- ══════════════════════════════════════════════════════════════════════════
-- Migration: one payment, several ways of paying (2026-12-22)
--
-- A student can hand over one amount in more than one way: 6,000 as 3,000 cash and 3,000 GPay. That
-- is ONE payment and ONE invoice (one instalment, GST worked out on the whole amount), so the ways
-- of paying live in a child table:
--
--   payment_parts   one row per way of paying: method, amount, optional reference (UTR, cheque no.)
--
--   * Every payment has at least one part, and its parts always add up to the payment amount.
--     The rule is checked when the transaction commits, so no write path can break it (and a
--     payment fixed by hand in the SQL editor either keeps its single part in step or fails loudly).
--   * payments.method stays: the method itself for one part, the new value 'Split' for several.
--     payments.transaction_id is the reference for one part and empty for a split (each part keeps
--     its own). Old readers of payments keep working; reports and invoices read the parts.
--   * A payment written without parts (every caller before today, the seed files, a manual insert)
--     gets its single part from a trigger. Nothing else has to change.
--   * record_payment / record_payment_idempotent take an optional p_parts list:
--       [{"method": "Cash", "amount": 300000, "transaction_id": null}, {"method": "UPI", ...}]
--     amounts in paise. 1 to 5 parts, every method from the list, every amount above zero, and the
--     total must equal p_amount. The same method may appear twice (two UPI transfers, two UTRs).
--     When parts are sent, p_method and p_transaction_id are ignored.
--   * Old signatures are replaced, not kept beside the new ones: PostgREST cannot choose between
--     two overloads that differ only by a defaulted argument. The old build (which sends no parts)
--     keeps working because the new argument defaults to null.
--
-- Cancelling an invoice cancels the whole payment; its parts stay as the record of how it was paid.
--
-- Also here (nothing else reads the new table until this is applied):
--   * create_student_with_payment takes the first payment's parts as p_student->'payment_parts'
--     (the signature is unchanged, so the enrolment form needs no new function).
--   * public_verify_invoice returns each part's method and amount. References are not returned for
--     a split: a split payment has no payment-level reference, and a part's reference stays inside.
--
-- Rollback (nothing else depends on the table until the app that reads it ships):
--   drop trigger audit_payment_parts_trigger on public.payment_parts;
--   drop trigger _800_default_part on public.payments;  drop trigger _805_sync_single_part on public.payments;
--   drop trigger _810_check_parts on public.payments;
--   drop table public.payment_parts;
--   drop function public.assert_payment_parts_balance(text), public.tg__payments__default_part(),
--     public.tg__payments__sync_single_part(), public.tg__payments__check_parts(),
--     public.tg__payment_parts__check_parts();
--   restore record_payment / record_payment_idempotent from 20261210120000 / 20261206120000, and
--   delete any payment whose method is 'Split' before re-adding the old payments_method_check.
-- ══════════════════════════════════════════════════════════════════════════

-- ── Methods: 'Split' marks a payment made in more than one way ──────────────
alter table public.payments drop constraint payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other', 'Split'));

-- ── The table ───────────────────────────────────────────────────────────────
create table public.payment_parts (
  id uuid primary key default gen_random_uuid(),
  payment_id text not null references public.payments (id) on delete cascade,
  position smallint not null check (position >= 1),
  -- A part is always one real way of paying; 'Split' only describes the payment as a whole.
  method text not null check (method in ('UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other')),
  amount bigint not null check (amount > 0),
  transaction_id text check (transaction_id is null or btrim(transaction_id) <> ''),
  created_at timestamptz not null default now(),
  unique (payment_id, position)
);

comment on table public.payment_parts is
  'How a payment was made: one row per method. The amounts add up to payments.amount (checked at commit).';
comment on column public.payment_parts.amount is 'Paise paid by this method.';
comment on column public.payment_parts.transaction_id is 'UTR, UPI reference or cheque number for this part, if any.';

alter table public.payment_parts enable row level security;
revoke all on public.payment_parts from anon, authenticated;
grant select on public.payment_parts to authenticated;

-- Same readers as payments (staff never see fees); nobody signed in writes the table directly.
create policy "Payment parts select policy" on public.payment_parts
  for select to authenticated
  using ((select public.is_current_user_manager()));
create policy require_mfa on public.payment_parts as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));

-- ── Every payment so far was made one way: copy it ──────────────────────────
-- (A copy, not an edit: no payment, balance or invoice changes.)
insert into public.payment_parts (payment_id, position, method, amount, transaction_id, created_at)
select p.id, 1, p.method, p.amount, nullif(btrim(p.transaction_id), ''), p.created_at
  from public.payments p;

-- ── The parts of a payment always add up ────────────────────────────────────
create function public.assert_payment_parts_balance(p_payment_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_amount bigint;
  v_method text;
  v_count integer;
  v_sum bigint;
  v_first text;
begin
  select p.amount, p.method into v_amount, v_method from public.payments p where p.id = p_payment_id;
  -- The payment itself was deleted; its parts went with it.
  if not found then return; end if;

  select count(*)::integer, coalesce(sum(pp.amount), 0)::bigint, min(pp.method)
    into v_count, v_sum, v_first
    from public.payment_parts pp where pp.payment_id = p_payment_id;

  if v_count = 0 then
    raise exception 'PAYMENT_PARTS_MISSING: payment % has no parts', p_payment_id using errcode = 'P0001';
  end if;
  if v_sum <> v_amount then
    raise exception 'PAYMENT_PARTS_MISMATCH: the parts of payment % add up to % but the payment is %',
      p_payment_id, v_sum, v_amount using errcode = 'P0001';
  end if;
  if v_count = 1 and v_method <> v_first then
    raise exception 'PAYMENT_PARTS_MISMATCH: payment % says % but its only part says %',
      p_payment_id, v_method, v_first using errcode = 'P0001';
  end if;
  if v_count > 1 and v_method <> 'Split' then
    raise exception 'PAYMENT_PARTS_MISMATCH: payment % has % parts but its method is %',
      p_payment_id, v_count, v_method using errcode = 'P0001';
  end if;
end $function$;

revoke all on function public.assert_payment_parts_balance(text) from public, anon, authenticated;

create function public.tg__payments__check_parts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform public.assert_payment_parts_balance(new.id);
  return null;
end $function$;

create function public.tg__payment_parts__check_parts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.assert_payment_parts_balance(new.payment_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.payment_id is distinct from new.payment_id) then
    perform public.assert_payment_parts_balance(old.payment_id);
  end if;
  return null;
end $function$;

revoke all on function public.tg__payments__check_parts() from public, anon, authenticated;
revoke all on function public.tg__payment_parts__check_parts() from public, anon, authenticated;

-- Deferred: a payment and its parts are written by separate statements of one transaction.
create constraint trigger _810_check_parts
  after insert or update of amount, method on public.payments
  deferrable initially deferred
  for each row execute function public.tg__payments__check_parts();
create constraint trigger _810_check_parts
  after insert or update or delete on public.payment_parts
  deferrable initially deferred
  for each row execute function public.tg__payment_parts__check_parts();

-- ── A payment written without parts gets its single part ────────────────────
create function public.tg__payments__default_part()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- record_payment sets this when it writes the parts itself.
  if coalesce(current_setting('app.payment_parts', true), '') = 'explicit' then
    return null;
  end if;
  insert into public.payment_parts (payment_id, position, method, amount, transaction_id)
  values (new.id, 1, new.method, new.amount, nullif(btrim(new.transaction_id), ''));
  return null;
end $function$;

-- Fixing a one-part payment by hand (its method, amount or reference) fixes its part too.
create function public.tg__payments__sync_single_part()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.method = 'Split' then return null; end if;
  if (select count(*) from public.payment_parts pp where pp.payment_id = new.id) = 1 then
    update public.payment_parts pp
       set method = new.method, amount = new.amount, transaction_id = nullif(btrim(new.transaction_id), '')
     where pp.payment_id = new.id
       and (pp.method, pp.amount, pp.transaction_id)
           is distinct from (new.method, new.amount, nullif(btrim(new.transaction_id), ''));
  end if;
  return null;
end $function$;

revoke all on function public.tg__payments__default_part() from public, anon, authenticated;
revoke all on function public.tg__payments__sync_single_part() from public, anon, authenticated;

create trigger _800_default_part
  after insert on public.payments
  for each row execute function public.tg__payments__default_part();
create trigger _805_sync_single_part
  after update of amount, method, transaction_id on public.payments
  for each row execute function public.tg__payments__sync_single_part();

-- Audited like the payment itself (created after the copy above, so the copy is not logged).
create trigger audit_payment_parts_trigger
  after insert or update or delete on public.payment_parts
  for each row execute function public.audit_log_trigger_function();

-- ── record_payment: optional parts ──────────────────────────────────────────
drop function public.record_payment_idempotent(text, text, integer, bigint, text, date, text, text, text, text);
drop function public.record_payment(integer, bigint, text, date, text, text, text, text);

create function public.record_payment(
  p_student_register_id integer, p_amount bigint, p_method text, p_payment_date date,
  p_transaction_id text, p_custom_note text, p_payment_type text, p_verification_code text,
  p_parts jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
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
  v_method text;
  v_reference text := p_transaction_id;
  v_explicit boolean := p_parts is not null and jsonb_typeof(p_parts) <> 'null';
  v_parts jsonb := '[]'::jsonb;
  v_part jsonb;
  v_ordinal integer;
  v_part_method text;
  v_part_amount bigint;
  v_part_reference text;
  v_sum bigint := 0;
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

  if not v_explicit then
    v_method := public.normalize_payment_method(p_method);
    if v_method is null then
      raise exception 'INVALID_PAYMENT_METHOD' using errcode = '22023';
    end if;
  else
    -- Several ways of paying: validate each one and make sure they add up to the payment.
    if jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) not between 1 and 5 then
      raise exception 'INVALID_PAYMENT_PARTS: send between 1 and 5 parts' using errcode = '22023';
    end if;
    for v_part, v_ordinal in
      select e.value, e.ord::integer from jsonb_array_elements(p_parts) with ordinality as e(value, ord)
    loop
      if jsonb_typeof(v_part) is distinct from 'object' then
        raise exception 'INVALID_PAYMENT_PARTS: each part must be an object' using errcode = '22023';
      end if;
      v_part_method := public.normalize_payment_method(v_part ->> 'method');
      if v_part_method is null then
        raise exception 'INVALID_PAYMENT_METHOD' using errcode = '22023';
      end if;
      if jsonb_typeof(v_part -> 'amount') is distinct from 'number' or (v_part ->> 'amount') !~ '^[0-9]{1,15}$' then
        raise exception 'INVALID_PAYMENT_PARTS: amounts are whole paise' using errcode = '22023';
      end if;
      v_part_amount := (v_part ->> 'amount')::bigint;
      if v_part_amount <= 0 then
        raise exception 'INVALID_PAYMENT_PARTS: amounts must be positive' using errcode = '22023';
      end if;
      v_part_reference := nullif(btrim(v_part ->> 'transaction_id'), '');
      if v_part_reference is not null and length(v_part_reference) > 100 then
        raise exception 'INVALID_PAYMENT_PARTS: a reference is too long' using errcode = '22023';
      end if;
      v_sum := v_sum + v_part_amount;
      v_parts := v_parts || jsonb_build_array(jsonb_build_object(
        'position', v_ordinal, 'method', v_part_method, 'amount', v_part_amount, 'transaction_id', v_part_reference
      ));
    end loop;
    if v_sum <> p_amount then
      raise exception 'PAYMENT_PARTS_MISMATCH: the parts add up to % but the payment is %', v_sum, p_amount
        using errcode = 'P0001';
    end if;
    if jsonb_array_length(v_parts) = 1 then
      v_method := v_parts -> 0 ->> 'method';
      v_reference := v_parts -> 0 ->> 'transaction_id';
    else
      -- Each part keeps its own reference.
      v_method := 'Split';
      v_reference := null;
    end if;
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
  -- taken out of the amount, never added on top of it. How it was paid does not change the tax.
  v_inclusive := true;
  select t.cgst, t.sgst into v_cgst, v_sgst from public.compute_payment_tax(p_amount, v_rate, v_inclusive) t;

  select count(*)::integer + 1 into v_instance
    from public.payments p where p.student_id = v_student.id and p.cancelled_at is null;
  v_type := coalesce(v_type, public.ordinal_label(v_instance) || ' Part Fees Payment');

  perform set_config('app.atomic_payment_rpc', 'on', true);
  if v_explicit then
    perform set_config('app.payment_parts', 'explicit', true);
  end if;
  insert into public.payments (
    student_id, student_register_id, method, amount, payment_date, transaction_id, custom_note,
    gst_rate, cgst, sgst, gst_inclusive, payment_type, instance_number
  ) values (
    v_student.id, v_student.register_id, v_method, p_amount, v_date, v_reference, p_custom_note,
    v_rate, v_cgst, v_sgst, v_inclusive, v_type, v_instance
  ) returning * into v_payment;
  if v_explicit then
    insert into public.payment_parts (payment_id, position, method, amount, transaction_id)
    select v_payment.id, x."position", x.method, x.amount, x.transaction_id
      from jsonb_to_recordset(v_parts) as x("position" smallint, method text, amount bigint, transaction_id text);
    perform set_config('app.payment_parts', '', true);
  end if;

  select * into v_student from public.students where id = v_student.id;

  insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
  values ('invoice', v_payment.id, p_verification_code, 'active');

  return jsonb_build_object(
    'payment', to_jsonb(v_payment),
    'student', to_jsonb(v_student),
    'verification_code', p_verification_code,
    'parts', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'position', pp.position, 'method', pp.method, 'amount', pp.amount, 'transaction_id', pp.transaction_id
        ) order by pp.position
      ), '[]'::jsonb)
      from public.payment_parts pp where pp.payment_id = v_payment.id
    )
  );
end
$function$;

revoke all on function public.record_payment(integer, bigint, text, date, text, text, text, text, jsonb)
  from public, anon, authenticated;

create function public.record_payment_idempotent(
  p_idempotency_key text, p_request_hash text, p_student_register_id integer, p_amount bigint,
  p_method text, p_payment_date date, p_transaction_id text, p_custom_note text,
  p_payment_type text, p_verification_code text, p_parts jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_response jsonb;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p where p.id = v_actor and p.role in ('admin', 'moderator') and p.disabled_at is null
  ) then raise exception 'Only admins and moderators can record payments' using errcode = '42501'; end if;

  v_response := public.idempotency_begin(v_actor, p_idempotency_key, p_request_hash);
  if v_response is not null then return v_response; end if;

  v_response := public.record_payment(
    p_student_register_id, p_amount, p_method, p_payment_date, p_transaction_id,
    p_custom_note, p_payment_type, p_verification_code, p_parts
  );
  perform public.idempotency_finish(v_actor, p_idempotency_key, v_response);
  return v_response;
end $function$;

revoke all on function public.record_payment_idempotent(text, text, integer, bigint, text, date, text, text, text, text, jsonb)
  from public, anon;
grant execute on function public.record_payment_idempotent(text, text, integer, bigint, text, date, text, text, text, text, jsonb)
  to authenticated;

-- ── Enrolment: the first payment may be made in several ways ────────────────
-- Same as 20261221120000_student_class_days, except the first payment passes
-- p_student->'payment_parts' on to record_payment.
create or replace function public.create_student_with_payment(
  p_student jsonb,
  p_initial_payment_amount bigint,
  p_initial_payment_date date,
  p_verification_code text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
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
  v_class_days smallint[];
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

  -- The days of the week this student attends (1 = Monday … 7 = Sunday); Monday to Friday when not given.
  v_class_days := array(
    select distinct e::smallint from jsonb_array_elements_text(coalesce(p_student->'class_days', '[]'::jsonb)) e order by 1
  );
  if cardinality(v_class_days) = 0 then
    v_class_days := array[1, 2, 3, 4, 5]::smallint[];
  end if;

  insert into public.students (
    name, phone, course, batch, batch_start_date, batch_end_date, class_days, total, paid, status, gender, dob, alt_phone,
    marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
  ) values (
    p_student->>'name', p_student->>'phone', v_course_name, p_student->>'batch',
    coalesce(nullif(p_student->>'batch_start_date', '')::date, public.india_today()),
    -- A custom end date (a shorter or longer batch at the course fee); blank leaves it to the course length.
    nullif(p_student->>'batch_end_date', '')::date,
    v_class_days,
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
    -- payment_parts (optional): the ways the first payment was made, [{"method", "amount" (paise), "transaction_id"}].
    v_payment := public.record_payment(
      v_student.register_id, p_initial_payment_amount, v_method,
      coalesce(p_initial_payment_date, public.india_today()), null, null, null::text, p_verification_code,
      p_student->'payment_parts'
    );
    select * into v_student from public.students where id = v_student.id;
  end if;

  return jsonb_build_object('student', to_jsonb(v_student), 'initial_payment', v_payment);
end
$function$;

revoke all on function public.create_student_with_payment(jsonb, bigint, date, text) from public, anon;
grant execute on function public.create_student_with_payment(jsonb, bigint, date, text) to authenticated;

-- ── Public invoice page: how it was paid ────────────────────────────────────
-- Same as 20261226120000_public_verify_invoice, plus the method and amount of each part.
create or replace function public.public_verify_invoice(p_code text)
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
      'grand_total', d.grand_total,
      'payment_parts', (
        select coalesce(jsonb_agg(
          jsonb_build_object('position', pp.position, 'method', pp.method, 'amount', pp.amount)
          order by pp.position
        ), '[]'::jsonb)
        from public.payment_parts as pp where pp.payment_id = d.id
      )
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

revoke all on function public.public_verify_invoice(text) from public, anon, authenticated;
grant execute on function public.public_verify_invoice(text) to anon, authenticated;

