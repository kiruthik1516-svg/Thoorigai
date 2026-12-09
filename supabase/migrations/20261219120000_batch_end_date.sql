-- ══════════════════════════════════════════════════════════════════════════
-- Migration: batch end date (2026-12-09)
--
--   students.batch_end_date: the day a student's batch ends. It follows the batch start date and the
--   course length ("3 Months", "6 weeks") on its own, so lists can tell running students from ended ones.
--
--   - batch_end_for(start, duration) reads the length the same way the app does (lib/batch-schedule.ts):
--     whole months by calendar, a part month as 30-day units, weeks as 7 days; null when unreadable.
--   - A new student gets the date automatically. Changing the start date or the course works it out again.
--   - An admin or moderator can set the date by hand (a longer batch, a pause). Such a date is kept
--     (batch_end_manual) until it is cleared, which returns it to automatic.
--   - Changing a course's duration moves the end date of its students that are still automatic.
--   - Existing students are filled in from their start date and course length.
-- ══════════════════════════════════════════════════════════════════════════

-- 1. Reads a course length and adds it to a start date.
create or replace function public.batch_end_for(p_start date, p_duration text)
returns date
language plpgsql
immutable
set search_path = ''
as $function$
declare
  m text[];
  v_amount numeric;
  v_whole int;
begin
  if p_start is null then return null; end if;
  m := regexp_match(coalesce(p_duration, ''), '^\s*(\d+(?:\.\d+)?)\s*(months?|mo|weeks?|wks?)\y', 'i');
  if m is null then return null; end if;
  v_amount := m[1]::numeric;
  if v_amount <= 0 or v_amount > 600 then return null; end if;
  if lower(m[2]) like 'w%' then
    return p_start + round(v_amount * 7)::int;
  end if;
  v_whole := trunc(v_amount)::int;
  return (p_start + make_interval(months => v_whole))::date + round((v_amount - v_whole) * 30)::int;
end
$function$;

revoke all on function public.batch_end_for(date, text) from public, anon;
grant execute on function public.batch_end_for(date, text) to authenticated, service_role;

-- 2. Columns, filled in for everyone already enrolled (before the trigger exists, so none count as manual).
alter table public.students
  add column batch_end_date date,
  add column batch_end_manual boolean not null default false;

update public.students s
   set batch_end_date = public.batch_end_for(
     s.batch_start_date,
     (select c.duration from public.courses c where lower(btrim(c.name)) = lower(btrim(s.course)) order by c.id limit 1)
   );

alter table public.students
  add constraint students_batch_end_after_start
  check (batch_end_date is null or batch_start_date is null or batch_end_date >= batch_start_date);

create index students_batch_end_date_idx on public.students (batch_end_date);

grant select (batch_end_date) on public.students to authenticated;
grant update (batch_end_date) on public.students to authenticated;

-- 3. Keeps the date in step with the start date and the course.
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
    return new;
  else
    -- The start date or the course changed on its own: a new batch, so a new date.
    new.batch_end_manual := false;
  end if;

  select c.duration into v_duration
    from public.courses c
   where lower(btrim(c.name)) = lower(btrim(new.course))
   order by c.id
   limit 1;
  new.batch_end_date := public.batch_end_for(new.batch_start_date, v_duration);
  return new;
end
$function$;

revoke all on function public.tg__students__set_batch_end() from public, anon, authenticated;

create trigger _100_set_batch_end
  before insert or update of batch_start_date, course, batch_end_date on public.students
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
       set batch_end_date = public.batch_end_for(s.batch_start_date, new.duration)
     where not s.batch_end_manual
       and lower(btrim(s.course)) = lower(btrim(new.name));
    perform set_config('app.batch_end_auto', 'off', true);
  end if;
  return null;
end
$function$;

revoke all on function public.tg__courses__sync_batch_end() from public, anon, authenticated;

create trigger _910_sync_batch_end
  after update of duration on public.courses
  for each row execute function public.tg__courses__sync_batch_end();

-- 5. The enrolment function needs no change: the trigger fills the date for the new row.
