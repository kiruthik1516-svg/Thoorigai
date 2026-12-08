-- ══════════════════════════════════════════════════════════════════════════
-- Migration: batch start date and pinned courses (2026-12-08)
--
--   1. students.batch_start_date: the day a student's batch begins. With the course's duration it
--      gives an end date and a "month 3 of 6" progress. Existing students are filled from a date-shaped
--      batch, else their first payment (the best record of when they started), else the day they were added.
--      New students start today unless the form names a date. Anyone who may edit a student may
--      edit the date (same rule as the other profile columns).
--   2. user_pinned_courses: the courses a person pins on the attendance page for quick marking.
--      Own rows only, and only courses the person can open.
-- ══════════════════════════════════════════════════════════════════════════

-- 1. Batch start date.
alter table public.students add column batch_start_date date;

-- A batch written as a date (what the enrolment form used to save) is the start date; otherwise the first
-- payment, otherwise the day the student was added (India time).
do $backfill$
declare
  r record;
  v_date date;
begin
  for r in select s.id, s.batch, s.created_at from public.students s loop
    v_date := null;
    if r.batch ~ '^\d{4}-\d{2}-\d{2}$' then
      begin
        v_date := r.batch::date;
      exception when others then
        v_date := null;
      end;
      if v_date < date '2020-01-01' then v_date := null; end if;
    end if;
    update public.students
       set batch_start_date = coalesce(
         v_date,
         (select min(p.payment_date) from public.payments p where p.student_id = r.id and p.cancelled_at is null),
         (r.created_at at time zone 'Asia/Kolkata')::date
       )
     where id = r.id;
  end loop;
end
$backfill$;

alter table public.students
  add constraint students_batch_start_from_2020 check (batch_start_date is null or batch_start_date >= date '2020-01-01');

grant select (batch_start_date) on public.students to authenticated;
grant update (batch_start_date) on public.students to authenticated;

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
    name, phone, course, batch, batch_start_date, total, paid, status, gender, dob, alt_phone,
    marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
  ) values (
    p_student->>'name', p_student->>'phone', v_course_name, p_student->>'batch',
    coalesce(nullif(p_student->>'batch_start_date', '')::date, public.india_today()),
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

-- 2. Pinned courses.
create table public.user_pinned_courses (
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

alter table public.user_pinned_courses enable row level security;
revoke all on public.user_pinned_courses from anon, public;
grant select, insert, delete on public.user_pinned_courses to authenticated;

create policy user_pinned_courses_select_own on public.user_pinned_courses
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_pinned_courses_insert_own on public.user_pinned_courses
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.can_access_course(course_id)));
create policy user_pinned_courses_delete_own on public.user_pinned_courses
  for delete to authenticated using (user_id = (select auth.uid()));

-- The foreign key on course_id is searched when a course is deleted.
create index user_pinned_courses_course_id_idx on public.user_pinned_courses (course_id);
