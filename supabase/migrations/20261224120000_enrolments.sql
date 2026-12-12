-- ══════════════════════════════════════════════════════════════════════════
-- Migration: enrolments — one row per student per course (2026-12-10)
--
--   A student record holds one course. This is the first step towards several: each student's course,
--   batch dates, class days and fee are also kept as a row in enrolments, and every payment and
--   certificate says which enrolment it belongs to.
--
--   Nothing the app reads or writes changes. students is still the record that gets edited; triggers
--   keep each student's enrolment the same as it. Attendance and test scores already name their
--   course, so (student, course) links them without a new column.
--
--   Until the app can add a second course, a student has exactly one enrolment
--   (enrolments_one_per_student).
--
-- Rollback:
--   drop trigger _800_sync_enrolment on public.students;
--   drop trigger set_enrolment on public.payments;
--   drop trigger set_enrolment on public.certificates;
--   alter table public.payments drop column enrolment_id;
--   alter table public.certificates drop column enrolment_id;
--   drop table public.enrolments;
--   drop function public.tg__students__sync_enrolment(), public.tg__payments__set_enrolment(),
--     public.tg__certificates__set_enrolment();
-- ══════════════════════════════════════════════════════════════════════════

-- No student may change between the copy below and the triggers that keep it current. The lock sits in a
-- DO block because the Supabase CLI does not open a transaction block, and a bare LOCK TABLE then fails.
do $$
begin
  lock table public.students, public.payments, public.certificates in share row exclusive mode;
end
$$;

create table public.enrolments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  course_id text not null references public.courses (id) on delete restrict,
  batch text not null,
  batch_start_date date,
  batch_end_date date,
  batch_end_manual boolean not null default false,
  class_days smallint[] not null,
  total bigint not null,
  paid bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrolments_student_course_key unique (student_id, course_id),
  -- Lets payments and certificates require an enrolment of their own student.
  constraint enrolments_id_student_key unique (id, student_id),
  constraint enrolments_one_per_student unique (student_id)
);

create index enrolments_course_id_idx on public.enrolments (course_id);

comment on table public.enrolments is
  'A student on a course: batch dates, class days and fee. Kept in step with public.students by trigger.';

-- Fees follow the same rule as on students: signed-in users cannot read total or paid.
alter table public.enrolments enable row level security;
revoke all on public.enrolments from anon, authenticated;
grant select (
  id, student_id, course_id, batch, batch_start_date, batch_end_date, batch_end_manual, class_days,
  created_at, updated_at
) on public.enrolments to authenticated;
grant all on public.enrolments to service_role;

create policy "Enrolments select policy" on public.enrolments
  for select to authenticated
  using ((select public.can_access_course(course_id)));
create policy require_mfa on public.enrolments as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));

-- ── Copy every student's current course ─────────────────────────────────────
insert into public.enrolments (
  student_id, course_id, batch, batch_start_date, batch_end_date, batch_end_manual, class_days,
  total, paid, created_at, updated_at
)
select s.id, c.id, s.batch, s.batch_start_date, s.batch_end_date, s.batch_end_manual, s.class_days,
       s.total, s.paid, s.created_at, s.updated_at
  from public.students s
  cross join lateral (
    select c.id from public.courses c
     where lower(btrim(c.name)) = lower(btrim(s.course))
     order by c.id
     limit 1
  ) c;

create trigger _200_set_updated_at before update on public.enrolments
  for each row execute function public.tg__set_updated_at();

-- ── Link payments and certificates ──────────────────────────────────────────
alter table public.payments add column enrolment_id uuid;
alter table public.payments add constraint payments_enrolment_fkey
  foreign key (enrolment_id, student_id) references public.enrolments (id, student_id);
create index payments_enrolment_id_idx on public.payments (enrolment_id);

alter table public.certificates add column enrolment_id uuid;
alter table public.certificates add constraint certificates_enrolment_fkey
  foreign key (enrolment_id, student_id) references public.enrolments (id, student_id);
create index certificates_enrolment_id_idx on public.certificates (enrolment_id);

-- Filling in the new column is not an edit of the payment: keep its last-changed time, and do not
-- write an audit entry for each one.
alter table public.payments disable trigger _200_set_updated_at;
alter table public.payments disable trigger audit_payments_trigger;
update public.payments p set enrolment_id = e.id from public.enrolments e where e.student_id = p.student_id;
alter table public.payments enable trigger _200_set_updated_at;
alter table public.payments enable trigger audit_payments_trigger;

update public.certificates c set enrolment_id = e.id from public.enrolments e where e.student_id = c.student_id;

-- ── Keep them current ───────────────────────────────────────────────────────
create function public.tg__students__sync_enrolment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_course_id text;
begin
  select c.id into v_course_id from public.courses c
   where lower(btrim(c.name)) = lower(btrim(new.course))
   order by c.id
   limit 1;
  -- The app only saves courses from the course list; a name typed straight into the database has
  -- nothing to point at.
  if v_course_id is null then
    return null;
  end if;

  insert into public.enrolments as e (
    student_id, course_id, batch, batch_start_date, batch_end_date, batch_end_manual, class_days,
    total, paid
  ) values (
    new.id, v_course_id, new.batch, new.batch_start_date, new.batch_end_date, new.batch_end_manual,
    new.class_days, new.total, new.paid
  )
  on conflict (student_id) do update set
    course_id = excluded.course_id,
    batch = excluded.batch,
    batch_start_date = excluded.batch_start_date,
    batch_end_date = excluded.batch_end_date,
    batch_end_manual = excluded.batch_end_manual,
    class_days = excluded.class_days,
    total = excluded.total,
    paid = excluded.paid
  -- Editing a phone number is not a change to the enrolment.
  where (e.course_id, e.batch, e.batch_start_date, e.batch_end_date, e.batch_end_manual, e.class_days,
         e.total, e.paid)
    is distinct from
        (excluded.course_id, excluded.batch, excluded.batch_start_date, excluded.batch_end_date,
         excluded.batch_end_manual, excluded.class_days, excluded.total, excluded.paid);
  return null;
end
$function$;

create trigger _800_sync_enrolment after insert or update on public.students
  for each row execute function public.tg__students__sync_enrolment();

create function public.tg__payments__set_enrolment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.enrolment_id is null then
    select e.id into new.enrolment_id from public.enrolments e where e.student_id = new.student_id;
  end if;
  return new;
end
$function$;

create trigger set_enrolment before insert on public.payments
  for each row execute function public.tg__payments__set_enrolment();

create function public.tg__certificates__set_enrolment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.enrolment_id is null then
    select e.id into new.enrolment_id from public.enrolments e where e.student_id = new.student_id;
  end if;
  return new;
end
$function$;

create trigger set_enrolment before insert on public.certificates
  for each row execute function public.tg__certificates__set_enrolment();

revoke all on function public.tg__students__sync_enrolment() from public, anon, authenticated;
revoke all on function public.tg__payments__set_enrolment() from public, anon, authenticated;
revoke all on function public.tg__certificates__set_enrolment() from public, anon, authenticated;

-- ── Nothing may be lost: stop, and undo everything, if the totals differ ────
do $$
begin
  if (select count(*) from public.enrolments) <> (select count(*) from public.students)
     or (select coalesce(sum(total), 0) from public.enrolments) <> (select coalesce(sum(total), 0) from public.students)
     or (select coalesce(sum(paid), 0) from public.enrolments) <> (select coalesce(sum(paid), 0) from public.students)
  then
    raise exception 'ENROLMENT_COPY_MISMATCH: not every student was copied. Check that each student''s course is in the course list.';
  end if;
  if exists (select 1 from public.payments where enrolment_id is null)
     or exists (select 1 from public.certificates where enrolment_id is null)
  then
    raise exception 'ENROLMENT_LINK_MISSING: a payment or certificate was left without an enrolment.';
  end if;
end
$$;

notify pgrst, 'reload schema';
