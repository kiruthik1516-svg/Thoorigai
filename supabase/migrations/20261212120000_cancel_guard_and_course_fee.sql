-- ══════════════════════════════════════════════════════════════════════════
-- Migration: payments under a certificate stay, and the fee follows the course (2026-12-05)
--
--   1. A payment cannot be cancelled while the student holds an active certificate: cancelling
--      would leave a valid certificate for unpaid fees (certificates are only issued once the fee
--      is fully paid). Revoke the certificate first, then cancel the payment.
--   2. Moving a student to another course sets their fee to that course's fee, GST included (a
--      course priced before GST adds it, as at enrolment). An admin who sets the fee in the same
--      edit keeps that fee. Renaming a course does not touch fees. If the new course's fee is
--      below what the student has already paid, the move is refused (COURSE_FEE_BELOW_PAID).
-- ══════════════════════════════════════════════════════════════════════════

create or replace function public.admin_cancel_payment(p_payment_id text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_student_id uuid;
  v_payment public.payments%rowtype;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p where p.id = v_actor and p.role = 'admin' and p.disabled_at is null
  ) then
    raise exception 'Only admins can cancel payments' using errcode = '42501';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 500 then
    raise exception 'CANCEL_REASON_REQUIRED' using errcode = '22023';
  end if;

  select p.student_id into v_student_id from public.payments p where p.id = p_payment_id;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002'; end if;
  -- Same lock order as record_payment and issue_certificate: the student row first.
  perform 1 from public.students s where s.id = v_student_id for update;
  select * into v_payment from public.payments p where p.id = p_payment_id for update;
  if v_payment.cancelled_at is not null then
    raise exception 'PAYMENT_ALREADY_CANCELLED' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.certificates c where c.student_id = v_student_id and c.revoked_at is null
  ) then
    raise exception 'CERTIFICATE_ISSUED: revoke the student''s certificate before cancelling a payment'
      using errcode = 'P0001';
  end if;

  update public.payments
     set cancelled_at = now(), cancelled_by = v_actor, cancel_reason = v_reason
   where id = p_payment_id
  returning * into v_payment;

  update public.verifiable_documents
     set status = 'revoked', revoked_at = coalesce(revoked_at, now())
   where doc_type = 'invoice' and reference_id = p_payment_id;

  return jsonb_build_object('payment', to_jsonb(v_payment));
end
$function$;

revoke all on function public.admin_cancel_payment(text, text) from public, anon;
grant execute on function public.admin_cancel_payment(text, text) to authenticated;

create or replace function public.tg__students__guard_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_course text;
  v_fee bigint;
  v_inclusive boolean;
  v_rate numeric;
  v_cgst bigint;
  v_sgst bigint;
begin
  if new.total is distinct from old.total then
    if not (select public.is_current_user_admin()) then
      raise exception 'Only admins can change a student''s fee' using errcode = '42501';
    end if;
    if new.total <= 0 then
      raise exception 'FEE_REQUIRED' using errcode = '22023';
    end if;
    if new.total < new.paid then
      raise exception 'FEE_BELOW_PAID' using errcode = '23514';
    end if;
  end if;
  if new.course is distinct from old.course then
    select c.name, c.fee, c.gst_inclusive into v_course, v_fee, v_inclusive from public.courses c
     where lower(btrim(c.name)) = lower(btrim(coalesce(new.course, '')))
     order by c.id limit 1;
    if v_course is null then
      raise exception 'COURSE_NOT_FOUND' using errcode = 'P0002';
    end if;
    new.course := v_course;

    -- The fee follows the course: not on a course rename, not when an admin set the fee in the
    -- same update, and not when only the spelling of the same course changed.
    if coalesce(current_setting('app.course_rename', true), '') <> 'on'
       and new.total is not distinct from old.total
       and lower(btrim(coalesce(old.course, ''))) is distinct from lower(btrim(v_course)) then
      if coalesce(v_fee, 0) <= 0 then
        raise exception 'FEE_REQUIRED' using errcode = '22023';
      end if;
      if not coalesce(v_inclusive, false) then
        select case when g.enabled then g.rate else 0 end into v_rate
          from public.gst_settings g where g.id = 'default';
        select t.cgst, t.sgst into v_cgst, v_sgst
          from public.compute_payment_tax(v_fee, coalesce(v_rate, 0), false) t;
        v_fee := v_fee + v_cgst + v_sgst;
      end if;
      if v_fee < new.paid then
        raise exception 'COURSE_FEE_BELOW_PAID' using errcode = '23514';
      end if;
      new.total := v_fee;
    end if;
  end if;
  return new;
end
$function$;

create or replace function public.tg__courses__rename_on_students()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if lower(btrim(NEW.name)) is distinct from lower(btrim(OLD.name)) then
    -- A rename keeps every enrolled student's fee (see tg__students__guard_changes).
    perform set_config('app.course_rename', 'on', true);
    update public.students
       set course = NEW.name
     where lower(btrim(course)) = lower(btrim(OLD.name));
    perform set_config('app.course_rename', '', true);
  end if;
  return null;
end $function$;

revoke all on function public.tg__courses__rename_on_students() from public, anon, authenticated;
