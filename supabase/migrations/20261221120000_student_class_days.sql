-- ══════════════════════════════════════════════════════════════════════════
-- Migration: class days per student (2026-12-09)
--
--   Courses run Monday to Friday; some internships also meet on Saturday. students.class_days holds the
--   weekdays a student attends (ISO numbers: 1 = Monday … 7 = Sunday), set at enrolment, Monday–Friday
--   by default.
--
--   The automatic batch end date now lands on a class day: the calendar end (start + course length) is
--   moved back to the last class day on or before it, never before the start. A date set by hand is kept
--   exactly as typed. Changing a student's class days works their automatic end date out again.
--
--   Existing students are Monday–Friday, so automatic end dates that fell on a Saturday or Sunday move
--   back to the Friday. Students who attend on Saturday need their class days edited.
-- ══════════════════════════════════════════════════════════════════════════

-- 1. The student's class days.
alter table public.students
  add column class_days smallint[] not null default array[1, 2, 3, 4, 5]::smallint[],
  add constraint students_class_days_valid
    check (cardinality(class_days) between 1 and 7 and class_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]);

grant select (class_days) on public.students to authenticated;
grant update (class_days) on public.students to authenticated;

-- 2. The end date, rolled back to a class day. A null list means every day counts (no rolling back).
drop function if exists public.batch_end_for(date, text);

create or replace function public.batch_end_for(p_start date, p_duration text, p_class_days smallint[] default null)
returns date
language plpgsql
immutable
set search_path = ''
as $function$
declare
  m text[];
  v_amount numeric;
  v_whole int;
  v_end date;
  v_step int := 0;
begin
  if p_start is null then return null; end if;
  m := regexp_match(coalesce(p_duration, ''), '^\s*(\d+(?:\.\d+)?)\s*(months?|mo|weeks?|wks?)\y', 'i');
  if m is null then return null; end if;
  v_amount := m[1]::numeric;
  if v_amount <= 0 or v_amount > 600 then return null; end if;
  if lower(m[2]) like 'w%' then
    v_end := p_start + round(v_amount * 7)::int;
  else
    v_whole := trunc(v_amount)::int;
    v_end := (p_start + make_interval(months => v_whole))::date + round((v_amount - v_whole) * 30)::int;
  end if;

  -- The last class day on or before the calendar end.
  if p_class_days is not null and cardinality(p_class_days) > 0 then
    while v_step < 7 and v_end > p_start and not (extract(isodow from v_end)::smallint = any (p_class_days)) loop
      v_end := v_end - 1;
      v_step := v_step + 1;
    end loop;
  end if;
  return v_end;
end
$function$;

revoke all on function public.batch_end_for(date, text, smallint[]) from public, anon;
grant execute on function public.batch_end_for(date, text, smallint[]) to authenticated, service_role;

-- 3. Keeps the date in step with the start date, the course and the class days.
create or replace function public.tg__students__set_batch_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_duration text;
begin
  -- A course's new length is carried to its students by tg__courses__sync_batch_end below.
  if coalesce(current_setting('app.batch_end_auto', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.batch_end_date is not null then
      new.batch_end_manual := true;
      return new;
    end if;
  elsif new.batch_end_date is distinct from old.batch_end_date and new.batch_end_date is not null then
    -- Someone chose a date.
    new.batch_end_manual := true;
    return new;
  elsif new.batch_end_date is null and old.batch_end_date is not null then
    -- Cleared: back to automatic.
    new.batch_end_manual := false;
  elsif new.batch_start_date is not distinct from old.batch_start_date
        and lower(btrim(new.course)) is not distinct from lower(btrim(old.course)) then
    -- Only the class days may have changed: they move an automatic date, never a hand-set one.
    if new.class_days is not distinct from old.class_days or new.batch_end_manual then
      return new;
    end if;
  else
    -- The start date or the course changed on its own: a new batch, so a new date.
    new.batch_end_manual := false;
  end if;

  select c.duration into v_duration
    from public.courses c
   where lower(btrim(c.name)) = lower(btrim(new.course))
   order by c.id
   limit 1;
  new.batch_end_date := public.batch_end_for(new.batch_start_date, v_duration, new.class_days);
  return new;
end
$function$;

revoke all on function public.tg__students__set_batch_end() from public, anon, authenticated;

drop trigger if exists _100_set_batch_end on public.students;
create trigger _100_set_batch_end
  before insert or update of batch_start_date, course, batch_end_date, class_days on public.students
  for each row execute function public.tg__students__set_batch_end();

-- 4. A course's new length moves the end date of its automatic students.
create or replace function public.tg__courses__sync_batch_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.duration is distinct from old.duration then
    perform set_config('app.batch_end_auto', 'on', true);
    update public.students s
       set batch_end_date = public.batch_end_for(s.batch_start_date, new.duration, s.class_days)
     where not s.batch_end_manual
       and lower(btrim(s.course)) = lower(btrim(new.name));
    perform set_config('app.batch_end_auto', 'off', true);
  end if;
  return null;
end
$function$;

-- 5. Everyone already enrolled is Monday–Friday: move automatic end dates off the weekend.
do $backfill$
begin
  -- One block, so the setting is still on when the update runs and none of these dates count as hand-set.
  perform set_config('app.batch_end_auto', 'on', true);
  update public.students s
     set batch_end_date = public.batch_end_for(
       s.batch_start_date,
       (select c.duration from public.courses c where lower(btrim(c.name)) = lower(btrim(s.course)) order by c.id limit 1),
       s.class_days
     )
   where not s.batch_end_manual
     and s.batch_end_date is not null;
  perform set_config('app.batch_end_auto', 'off', true);
end
$backfill$;

-- 6. Enrolment accepts class_days in the student details.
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
