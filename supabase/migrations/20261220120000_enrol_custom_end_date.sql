-- ══════════════════════════════════════════════════════════════════════════
-- Migration: enrolment with a custom end date (2026-12-09)
--
--   A batch can run shorter or longer than its course (say 20 days instead of 3 months) at the same
--   course fee. Enrolment now accepts batch_end_date in the student details; the end-date trigger from
--   20261219120000 keeps it as set by hand. Without one, the date follows the course length as before.
-- ══════════════════════════════════════════════════════════════════════════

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
    name, phone, course, batch, batch_start_date, batch_end_date, total, paid, status, gender, dob, alt_phone,
    marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
  ) values (
    p_student->>'name', p_student->>'phone', v_course_name, p_student->>'batch',
    coalesce(nullif(p_student->>'batch_start_date', '')::date, public.india_today()),
    -- A custom end date (a shorter or longer batch at the course fee); blank leaves it to the course length.
    nullif(p_student->>'batch_end_date', '')::date,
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

revoke all on function public.create_student_with_payment(jsonb, bigint, date, text) from public, anon;
grant execute on function public.create_student_with_payment(jsonb, bigint, date, text) to authenticated;
