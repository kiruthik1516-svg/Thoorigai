-- ══════════════════════════════════════════════════════════════════════════
-- Migration: team calendar, part 2 - the team's working-day rule (decision 2026-12-23)
--
--   One rule for "does the team work on this day?", kept in one place:
--     - not a weekly off (calendar_weekly_off: Sunday every week; every Saturday is a working day),
--     - and not a whole-day public holiday or office closure on the calendar.
--   A half day, an event and a person's leave do not make a day off for the team.
--   Student classes are a separate question: they follow each batch's own class days (part 3 adds holidays).
--
--   What follows the rule from now on:
--     - the 6 pm daily-update reminder: nothing on a holiday or closure, and nobody on leave is reminded;
--     - the week grids and the "last working day" on the dashboard (through get_working_calendar below).
--
--   Added:
--     public.is_working_day(date)               the rule, for the database's own jobs (service role only)
--     public.get_working_calendar(from, to)     the days off and who is on leave, for the app (team members)
--     public.send_daily_update_reminders(date)  now follows the rule and skips people on leave
--
-- Rollback: drop function public.get_working_calendar(date, date), public.is_working_day(date);
--   then run public.send_daily_update_reminders again as it is written in 20261208120000_daily_update_reminders.sql
--   (it checks the weekday for Sunday itself and does not know about leave).
-- ══════════════════════════════════════════════════════════════════════════

-- ── The rule ─────────────────────────────────────────────────────────────────
-- Not exposed to signed-in users: the app asks get_working_calendar(), which checks who is asking.
create or replace function public.is_working_day(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_date is not null
    -- The weekly off. "weeks" lists which occurrences in the month are off (null = every one):
    -- the 1st to 7th is the first, the 8th to 14th the second, and so on.
    and not exists (
      select 1
        from public.calendar_weekly_off w
       where w.weekday = extract(isodow from p_date)::smallint
         and (w.weeks is null or ((extract(day from p_date)::int - 1) / 7 + 1)::smallint = any (w.weeks))
    )
    -- A whole-day holiday or closure. A half day is still a working day.
    and not exists (
      select 1
        from public.calendar_events e
       where e.kind in ('holiday', 'closed')
         and not e.half_day
         and p_date between e.start_date and e.end_date
    );
$function$;

comment on function public.is_working_day(date) is
  'True when the team works that day: not a weekly off, and not a whole-day holiday or closure. Half days and leave do not count.';
revoke all on function public.is_working_day(date) from public, anon, authenticated;
grant execute on function public.is_working_day(date) to service_role;

-- ── What the app reads ───────────────────────────────────────────────────────
-- The days off (with the reason and, for a holiday or closure, its name) and the days people are on leave,
-- between two days. At most 62 days: the daily updates pages ask for a day or a week.
create or replace function public.get_working_calendar(p_from date, p_to date)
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
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception using errcode = '22023', message = 'CALENDAR_RANGE: ask for at most 62 days at a time.';
  end if;

  return jsonb_build_object(
    'offDays', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', d.day, 'reason', coalesce(d.kind, 'weekly-off'), 'title', d.title)
        order by d.day
      )
        from (
          select p_from + g.i as day, ev.kind, ev.title
            from generate_series(0, p_to - p_from) as g(i)
            -- The entry that closes the day. The same one the calendar page names (first by start, kind, title).
            left join lateral (
              select e.kind, e.title
                from public.calendar_events e
               where e.kind in ('holiday', 'closed')
                 and not e.half_day
                 and p_from + g.i between e.start_date and e.end_date
               order by e.start_date, e.kind, e.title
               limit 1
            ) ev on true
           where not public.is_working_day(p_from + g.i)
        ) d
    ), '[]'::jsonb),

    -- Leave on the calendar, one row per person per day.
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object('userId', l.user_id, 'date', l.day) order by l.day, l.user_id)
        from (
          select distinct e.user_id, d.day
            from public.calendar_events e
            join public.profiles p on p.id = e.user_id and p.disabled_at is null and p.removed_at is null
            cross join lateral (
              select greatest(e.start_date, p_from) + g.i as day
                from generate_series(0, least(e.end_date, p_to) - greatest(e.start_date, p_from)) as g(i)
            ) d
           where e.kind = 'leave'
             and e.start_date <= p_to
             and e.end_date >= p_from
        ) l
    ), '[]'::jsonb)
  );
end
$function$;

comment on function public.get_working_calendar(date, date) is
  'The days the team does not work (weekly off, holiday, closure) and the days people are on leave, for at most 62 days.';
revoke all on function public.get_working_calendar(date, date) from public, anon;
grant execute on function public.get_working_calendar(date, date) to authenticated, service_role;

-- ── The reminder follows the rule ────────────────────────────────────────────
-- Sends at most one reminder per person per day, so running it twice is harmless.
-- Returns how many reminders it sent.
create or replace function public.send_daily_update_reminders(p_work_date date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_day date := coalesce(p_work_date, public.current_india_date());
  v_sent integer;
begin
  -- Not on a weekly off (Sunday), a public holiday or a day the office is closed.
  if not public.is_working_day(v_day) then
    return 0;
  end if;

  insert into public.notifications (recipient_role, user_id, title, message, type, link, entity_type, entity_id)
  select 'all', p.id,
         'Post your daily update',
         'You have not posted what you did today. It takes a minute, and your manager reads it.',
         'info', '/daily-updates', 'daily_update_reminder', v_day::text
    from public.profiles p
   where p.role in ('admin', 'moderator', 'staff')
     and p.disabled_at is null
     and p.removed_at is null
     and not exists (select 1 from public.daily_updates u where u.user_id = p.id and u.work_date = v_day)
     -- Someone the calendar says is on leave is not nudged to write an update.
     and not exists (
       select 1 from public.calendar_events e
        where e.kind = 'leave' and e.user_id = p.id and v_day between e.start_date and e.end_date
     )
     and not exists (
       select 1 from public.notifications n
        where n.user_id = p.id and n.entity_type = 'daily_update_reminder' and n.entity_id = v_day::text
     );

  get diagnostics v_sent = row_count;
  return v_sent;
end;
$function$;

comment on function public.send_daily_update_reminders(date) is
  'Reminds every team member without an update for the day (default: today in India). Not on a day off (weekly off, holiday, closure) and not people on leave. Run by pg_cron at 18:00 IST, Monday to Saturday.';
