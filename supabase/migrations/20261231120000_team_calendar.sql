-- ══════════════════════════════════════════════════════════════════════════
-- Migration: team calendar, part 1 (decision 2026-12-23)
--
--   One calendar for the academy: public holidays, days the office is closed, people's leave and events.
--   Batch starts and ends, and leave marked in Daily updates, are read from where they already live
--   (enrolments, daily_updates); nothing is stored twice.
--
--   Nothing else in the app changes yet: reminders, attendance and batch end dates still ignore the
--   calendar. They follow in the next two parts.
--
--   Reads: every admin, moderator and staff member reads the whole calendar through get_calendar().
--          A leave note is returned only to a manager or to the person it is about.
--   Writes: admins and moderators, through save_calendar_event() and delete_calendar_event(), which
--          check the role and the sign-in code. Nothing signed in reads or writes the tables directly.
--   Weekly off: calendar_weekly_off holds the days the academy never works (Sunday every week to start).
--          Editing it comes with the next part.
--
-- Rollback (nothing else depends on these until the app that reads them ships):
--   drop function public.get_calendar(date, date), public.save_calendar_event(uuid, text, text, date, date, boolean, boolean, uuid, text),
--     public.delete_calendar_event(uuid);
--   drop table public.calendar_events, public.calendar_weekly_off;
-- ══════════════════════════════════════════════════════════════════════════

-- ── The events ───────────────────────────────────────────────────────────────
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  -- holiday: public holiday. closed: the office is shut. leave: one person is away. event: shown only.
  kind text not null check (kind in ('holiday', 'closed', 'leave', 'event')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  start_date date not null check (start_date between date '2020-01-01' and date '2100-12-31'),
  end_date date not null,
  -- A half day is still a working day (the team posts updates, classes run, only shorter).
  half_day boolean not null default false,
  -- Student classes do not run. Only for a whole-day holiday or closure.
  closes_classes boolean not null default false,
  -- The person on leave. Set for leave and only for leave.
  user_id uuid references public.profiles (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_dates check (end_date >= start_date and end_date - start_date <= 366),
  constraint calendar_events_leave_person check ((kind = 'leave') = (user_id is not null)),
  constraint calendar_events_half_day check (not half_day or kind in ('holiday', 'closed')),
  constraint calendar_events_closes_classes check (not closes_classes or (kind in ('holiday', 'closed') and not half_day))
);

comment on table public.calendar_events is
  'Holidays, closures, leave and events. Read through get_calendar(); written only through save_calendar_event().';
comment on column public.calendar_events.note is 'Shown to the team; for leave, only to managers and the person.';

create index calendar_events_range_idx on public.calendar_events (start_date, end_date);
create index calendar_events_user_idx on public.calendar_events (user_id) where user_id is not null;
create index calendar_events_created_by_idx on public.calendar_events (created_by) where created_by is not null;

-- The same thing twice on the same day is a slip, not two events.
create unique index calendar_events_no_duplicates on public.calendar_events (
  kind, lower(title), start_date, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

-- ── The weekly off ───────────────────────────────────────────────────────────
create table public.calendar_weekly_off (
  -- ISO weekday: 1 = Monday ... 7 = Sunday.
  weekday smallint primary key check (weekday between 1 and 7),
  -- Which occurrences in the month are off (1 = first, 2 = second ...); null means every week.
  weeks smallint[] check (weeks is null or (cardinality(weeks) between 1 and 5 and weeks <@ array[1, 2, 3, 4, 5]::smallint[])),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.calendar_weekly_off is 'The days the academy never works. Sunday, every week, to start with.';
create index calendar_weekly_off_updated_by_idx on public.calendar_weekly_off (updated_by) where updated_by is not null;

insert into public.calendar_weekly_off (weekday, weeks) values (7, null);

-- ── Access: no direct reads or writes ────────────────────────────────────────
alter table public.calendar_events enable row level security;
alter table public.calendar_weekly_off enable row level security;

revoke all on public.calendar_events, public.calendar_weekly_off from anon, authenticated;
grant all on public.calendar_events, public.calendar_weekly_off to service_role;

create policy require_mfa on public.calendar_events as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));
create policy require_mfa on public.calendar_weekly_off as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));

create trigger _200_set_updated_at before update on public.calendar_events
  for each row execute function public.tg__set_updated_at();

-- Audited like the other records people change by hand.
create trigger audit_calendar_events_trigger
  after insert or update or delete on public.calendar_events
  for each row execute function public.audit_log_trigger_function();

-- ── Read ─────────────────────────────────────────────────────────────────────
-- Everything the calendar page shows for a range of days, in one call.
create or replace function public.get_calendar(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_manager boolean;
begin
  if v_uid is null or not public.is_current_user_team_member() then
    raise exception using errcode = '42501', message = 'Only team members read the calendar.';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception using errcode = '22023', message = 'CALENDAR_RANGE: ask for at most 400 days at a time.';
  end if;
  v_manager := public.is_current_user_manager();

  return jsonb_build_object(
    'weeklyOff', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'weeks', w.weeks) order by w.weekday)
        from public.calendar_weekly_off w
    ), '[]'::jsonb),

    'events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'kind', e.kind,
          'title', e.title,
          'startDate', e.start_date,
          'endDate', e.end_date,
          'halfDay', e.half_day,
          'closesClasses', e.closes_classes,
          'userId', e.user_id,
          'personName', case when e.user_id is null then null
                             else coalesce(nullif(btrim(p.full_name), ''), 'Team member') end,
          -- A leave note is for managers and the person it is about.
          'note', case when e.kind <> 'leave' or v_manager or e.user_id = v_uid then e.note else '' end
        )
        order by e.start_date, e.kind, e.title
      )
        from public.calendar_events e
        left join public.profiles p on p.id = e.user_id
       where e.start_date <= p_to and e.end_date >= p_from
    ), '[]'::jsonb),

    -- Leave marked in Daily updates: the day and the person, never what they wrote.
    'leave', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'userId', u.user_id,
          'personName', coalesce(nullif(btrim(p.full_name), ''), 'Team member'),
          'date', u.work_date
        )
        order by u.work_date, p.full_name
      )
        from public.daily_updates u
        join public.profiles p on p.id = u.user_id
       where u.status = 'leave'
         and u.work_date between p_from and p_to
         and p.disabled_at is null
         and p.removed_at is null
    ), '[]'::jsonb),

    -- Batches starting and ending, from the students' enrolments. Only the courses this person may see.
    'batches', coalesce((
      select jsonb_agg(
        jsonb_build_object('kind', b.kind, 'date', b.day, 'course', b.course, 'batch', b.batch, 'students', b.students)
        order by b.day, b.course, b.kind
      )
        from (
          select 'start'::text as kind, en.batch_start_date as day, c.name as course, en.batch, count(*)::integer as students
            from public.enrolments en
            join public.courses c on c.id = en.course_id
           where en.batch_start_date between p_from and p_to and public.can_access_course(en.course_id)
           group by en.batch_start_date, c.name, en.batch
          union all
          select 'end'::text, en.batch_end_date, c.name, en.batch, count(*)::integer
            from public.enrolments en
            join public.courses c on c.id = en.course_id
           where en.batch_end_date between p_from and p_to and public.can_access_course(en.course_id)
           group by en.batch_end_date, c.name, en.batch
        ) b
    ), '[]'::jsonb)
  );
end
$function$;

comment on function public.get_calendar(date, date) is
  'The calendar for a range of days (at most 400): weekly off, events, leave from daily updates, and batch starts and ends.';
revoke all on function public.get_calendar(date, date) from public, anon;
grant execute on function public.get_calendar(date, date) to authenticated, service_role;

-- ── Write ────────────────────────────────────────────────────────────────────
-- Adds an event, or changes one when p_id is given. Admins and moderators.
create or replace function public.save_calendar_event(
  p_id uuid,
  p_kind text,
  p_title text,
  p_start_date date,
  p_end_date date default null,
  p_half_day boolean default false,
  p_closes_classes boolean default true,
  p_user_id uuid default null,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_title text := pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_note text := pg_catalog.btrim(coalesce(p_note, ''));
  v_end date := coalesce(p_end_date, p_start_date);
  v_half boolean := coalesce(p_half_day, false);
  v_closes boolean;
  v_row public.calendar_events;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not public.is_current_user_manager() then
    raise exception using errcode = '42501', message = 'Only admins and moderators change the calendar.';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;

  if p_kind is null or p_kind not in ('holiday', 'closed', 'leave', 'event') then
    raise exception using errcode = '22023', message = 'CALENDAR_KIND: choose holiday, office closed, leave or event.';
  end if;
  if p_start_date is null or p_start_date not between date '2020-01-01' and date '2100-12-31' then
    raise exception using errcode = '22023', message = 'CALENDAR_DATES: choose a start date.';
  end if;
  if v_end < p_start_date or v_end - p_start_date > 366 then
    raise exception using errcode = '22023', message = 'CALENDAR_DATES: the end cannot be before the start, or more than a year after it.';
  end if;
  if pg_catalog.char_length(v_note) > 500 then
    raise exception using errcode = '22023', message = 'CALENDAR_NOTE: a note is up to 500 characters.';
  end if;
  if v_half and p_kind not in ('holiday', 'closed') then
    raise exception using errcode = '22023', message = 'CALENDAR_HALF_DAY: only a holiday or closure can be a half day.';
  end if;

  if p_kind = 'leave' then
    if p_user_id is null or not exists (
      select 1 from public.profiles
       where id = p_user_id and role in ('admin', 'moderator', 'staff') and disabled_at is null and removed_at is null
    ) then
      raise exception using errcode = '22023', message = 'CALENDAR_PERSON: choose who is on leave.';
    end if;
    v_title := 'On leave';
  else
    if p_user_id is not null then
      raise exception using errcode = '22023', message = 'CALENDAR_PERSON: only leave belongs to a person.';
    end if;
    if v_title = '' or pg_catalog.char_length(v_title) > 80 or v_title ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'CALENDAR_TITLE: give it a name of up to 80 characters.';
    end if;
  end if;

  -- Classes close for a whole-day holiday or closure unless the person says they run.
  v_closes := p_kind in ('holiday', 'closed') and not v_half and coalesce(p_closes_classes, true);

  begin
    if p_id is null then
      insert into public.calendar_events (kind, title, start_date, end_date, half_day, closes_classes, user_id, note, created_by)
      values (p_kind, v_title, p_start_date, v_end, v_half, v_closes, p_user_id, v_note, v_uid)
      returning * into v_row;
    else
      update public.calendar_events
         set kind = p_kind, title = v_title, start_date = p_start_date, end_date = v_end, half_day = v_half,
             closes_classes = v_closes, user_id = p_user_id, note = v_note
       where id = p_id
      returning * into v_row;
      if not found then
        raise exception using errcode = 'P0002', message = 'CALENDAR_NOT_FOUND: that calendar entry was not found.';
      end if;
    end if;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'CALENDAR_DUPLICATE: that is already on the calendar for that day.';
  end;

  return pg_catalog.to_jsonb(v_row);
end
$function$;

revoke all on function public.save_calendar_event(uuid, text, text, date, date, boolean, boolean, uuid, text) from public, anon;
grant execute on function public.save_calendar_event(uuid, text, text, date, date, boolean, boolean, uuid, text)
  to authenticated, service_role;

-- Removes an event. Admins and moderators.
create or replace function public.delete_calendar_event(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not public.is_current_user_manager() then
    raise exception using errcode = '42501', message = 'Only admins and moderators change the calendar.';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;

  delete from public.calendar_events where id = p_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'CALENDAR_NOT_FOUND: that calendar entry was not found.';
  end if;
end
$function$;

revoke all on function public.delete_calendar_event(uuid) from public, anon;
grant execute on function public.delete_calendar_event(uuid) to authenticated, service_role;
