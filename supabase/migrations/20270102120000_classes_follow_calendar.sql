-- ══════════════════════════════════════════════════════════════════════════
-- Migration: team calendar, part 3 - student classes follow the calendar (decision 2026-12-23)
--
--   A holiday or an office closure can close student classes (the "classes closed" switch on the entry,
--   on by default for a whole-day holiday or closure). From now on:
--
--   - A batch's automatic end date never lands on a day classes are closed. Like a weekend, the day is
--     skipped and the date moves EARLIER, to the last day the batch meets. It never moves later, so a batch
--     does not run longer than it was promised. A date typed in by hand is left exactly as it was typed,
--     and so is the end date of a batch that has already ended.
--   - Adding, moving or removing a closing entry works the automatic end dates out again, for the batches
--     that have not ended. The change is an ordinary update of the student, so it is in the audit log.
--   - Attendance cannot be marked for a new student on a day classes are closed, except by an admin (the
--     "Mark anyway" on the attendance page, for a make-up class). A mark that is already there can still
--     be changed or cleared by whoever could before, so a record is never stranded.
--
--   Percentages need no change: they are worked out from the sessions that were marked, so a closed day
--   nobody marked has never counted against anyone. A session an admin marks on a closed day was held, so
--   it counts.
--
--   Added:
--     public.classes_closed_on(date)                  are student classes closed that day (service role only)
--     public.get_class_closures(from, to)             the closed days and their names, for the app (team members)
--     public.refresh_automatic_batch_ends()           works the automatic end dates out again (service role only)
--     public.batch_end_for(date, text, smallint[])    now skips closed days (was immutable; now stable)
--     triggers on calendar_events and attendance
--
-- Rollback:
--   drop trigger _900_refresh_batch_ends_ins on public.calendar_events;
--   drop trigger _900_refresh_batch_ends_upd on public.calendar_events;
--   drop trigger _900_refresh_batch_ends_del on public.calendar_events;
--   drop trigger _110_guard_closed_day on public.attendance;
--   drop function public.tg__calendar_events__refresh_batch_ends(), public.tg__attendance__guard_closed_day(),
--     public.refresh_automatic_batch_ends(), public.get_class_closures(date, date), public.classes_closed_on(date);
--   then run public.batch_end_for again as it is written in 20261221120000_student_class_days.sql.
--   End dates that already moved stay where they are; clear a date on the student to work it out again.
-- ══════════════════════════════════════════════════════════════════════════

-- ── Are classes closed that day? ─────────────────────────────────────────────
-- Only the calendar's "classes closed" entries count. The team's own weekly off does not: a student's class
-- days say which weekdays they attend.
create or replace function public.classes_closed_on(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_date is not null
    and exists (
      select 1
        from public.calendar_events e
       where e.closes_classes
         and p_date between e.start_date and e.end_date
    );
$function$;

comment on function public.classes_closed_on(date) is
  'True when a holiday or closure on the calendar closes student classes that day.';
revoke all on function public.classes_closed_on(date) from public, anon, authenticated;
grant execute on function public.classes_closed_on(date) to service_role;

-- ── What the app reads ───────────────────────────────────────────────────────
-- The days classes are closed between two days, each with the name of the entry that closes it. At most about
-- five years: the registration form looks ahead for a long course, and the log sheet looks back over a batch.
create or replace function public.get_class_closures(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null or not public.is_current_user_team_member() then
    raise exception using errcode = '42501', message = 'Only team members read the calendar.';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 2000 then
    raise exception using errcode = '22023', message = 'CALENDAR_RANGE: ask for at most 2000 days at a time.';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('date', d.day, 'title', d.title) order by d.day)
      from (
        select p_from + g.i as day, ev.title
          from generate_series(0, p_to - p_from) as g(i)
          -- The entry that closes the day: the same one the calendar names (first by start, kind, title).
          join lateral (
            select e.title
              from public.calendar_events e
             where e.closes_classes
               and p_from + g.i between e.start_date and e.end_date
             order by e.start_date, e.kind, e.title
             limit 1
          ) ev on true
      ) d
  ), '[]'::jsonb);
end
$function$;

comment on function public.get_class_closures(date, date) is
  'The days student classes are closed (holiday or closure that closes classes), with the name of the entry, for at most 2000 days.';
revoke all on function public.get_class_closures(date, date) from public, anon;
grant execute on function public.get_class_closures(date, date) to authenticated, service_role;

-- ── The end date skips closed days ───────────────────────────────────────────
-- The calendar end (start + course length) moves back to the last day the batch meets: a class day that is not
-- closed on the calendar. Never before the start. A null class-day list means every weekday counts, but a closed
-- day still does not.
-- It reads the calendar, so it is no longer immutable; it runs as its owner because signed-in users cannot read
-- calendar_events, and only the triggers below (and the service role) call it.
create or replace function public.batch_end_for(p_start date, p_duration text, p_class_days smallint[] default null)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  m text[];
  v_amount numeric;
  v_whole int;
  v_end date;
  v_step int := 0;
  v_has_days boolean := p_class_days is not null and cardinality(p_class_days) > 0;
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

  -- The last day the batch meets on or before the calendar end. 400 steps is more than the longest closure (366
  -- days) plus a week, so the loop always ends on a real day; the rest is a guard against a runaway.
  while v_step < 400 and v_end > p_start
        and (
          (v_has_days and not (extract(isodow from v_end)::smallint = any (p_class_days)))
          or public.classes_closed_on(v_end)
        ) loop
    v_end := v_end - 1;
    v_step := v_step + 1;
  end loop;
  return v_end;
end
$function$;

comment on function public.batch_end_for(date, text, smallint[]) is
  'The last day a batch meets: start plus the course length, moved back off weekdays the student does not attend and off days classes are closed on the calendar.';
revoke all on function public.batch_end_for(date, text, smallint[]) from public, anon, authenticated;
grant execute on function public.batch_end_for(date, text, smallint[]) to service_role;

-- ── Working the automatic end dates out again ────────────────────────────────
-- Only automatic dates (not set by hand) of batches that have not ended (end date today or later). A date that
-- cannot be worked out (the course has no readable length) is left as it is. Returns how many students changed.
-- The students trigger leaves these updates alone while app.batch_end_auto is on, as it does for a course whose
-- length changed; the update is audited like any other change to a student.
create or replace function public.refresh_automatic_batch_ends()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_changed integer;
begin
  perform set_config('app.batch_end_auto', 'on', true);
  update public.students s
     set batch_end_date = n.end_date
    from (
      select s2.id,
             public.batch_end_for(
               s2.batch_start_date,
               (select c.duration from public.courses c where lower(btrim(c.name)) = lower(btrim(s2.course)) order by c.id limit 1),
               s2.class_days
             ) as end_date
        from public.students s2
       where not s2.batch_end_manual
         and s2.batch_end_date >= public.india_today()
    ) n
   where s.id = n.id
     and n.end_date is not null
     and n.end_date is distinct from s.batch_end_date;
  get diagnostics v_changed = row_count;
  perform set_config('app.batch_end_auto', 'off', true);
  return v_changed;
end
$function$;

comment on function public.refresh_automatic_batch_ends() is
  'Works the automatic end dates of batches that have not ended out again, after the calendar changed which days classes are closed.';
revoke all on function public.refresh_automatic_batch_ends() from public, anon, authenticated;
grant execute on function public.refresh_automatic_batch_ends() to service_role;

create or replace function public.tg__calendar_events__refresh_batch_ends()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform public.refresh_automatic_batch_ends();
  return null;
end
$function$;

revoke all on function public.tg__calendar_events__refresh_batch_ends() from public, anon, authenticated;

-- Only an entry that closes (or closed) classes can move an end date, and only when its days or that switch changed:
-- renaming a holiday, or adding leave, does nothing here.
drop trigger if exists _900_refresh_batch_ends_ins on public.calendar_events;
create trigger _900_refresh_batch_ends_ins after insert on public.calendar_events
  for each row when (new.closes_classes)
  execute function public.tg__calendar_events__refresh_batch_ends();

drop trigger if exists _900_refresh_batch_ends_upd on public.calendar_events;
create trigger _900_refresh_batch_ends_upd after update on public.calendar_events
  for each row when (
    (old.closes_classes or new.closes_classes)
    and (old.closes_classes, old.start_date, old.end_date) is distinct from (new.closes_classes, new.start_date, new.end_date)
  )
  execute function public.tg__calendar_events__refresh_batch_ends();

drop trigger if exists _900_refresh_batch_ends_del on public.calendar_events;
create trigger _900_refresh_batch_ends_del after delete on public.calendar_events
  for each row when (old.closes_classes)
  execute function public.tg__calendar_events__refresh_batch_ends();

-- ── Attendance on a closed day ───────────────────────────────────────────────
-- A new mark for a day classes are closed needs an admin. Changing or clearing a mark that is already there is
-- not blocked. Only people working in the app are held to it (auth.uid() is set): a script or the database's own
-- jobs, which have no signed-in user, are not. The upsert the app uses runs this trigger even when it ends up
-- updating a row, so the row is looked for first.
create or replace function public.tg__attendance__guard_closed_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is not null
     and public.classes_closed_on(new.session_date)
     and not public.is_current_user_admin()
     and not exists (
       select 1
         from public.attendance a
        where a.student_id = new.student_id and a.course_id = new.course_id and a.session_date = new.session_date
     )
  then
    raise exception using errcode = '22023',
      message = 'CLASSES_CLOSED: classes are closed on that day. Only an admin can mark attendance for it.';
  end if;
  return new;
end
$function$;

revoke all on function public.tg__attendance__guard_closed_day() from public, anon, authenticated;

drop trigger if exists _110_guard_closed_day on public.attendance;
create trigger _110_guard_closed_day before insert on public.attendance
  for each row execute function public.tg__attendance__guard_closed_day();

-- ── Existing batches ─────────────────────────────────────────────────────────
-- Works the automatic dates out once with the rule as it now stands. Where nothing closes classes yet this
-- changes nothing.
do $refresh$
begin
  perform public.refresh_automatic_batch_ends();
end
$refresh$;
