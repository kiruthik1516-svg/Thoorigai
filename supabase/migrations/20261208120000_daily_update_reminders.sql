-- ══════════════════════════════════════════════════════════════════════════
-- Migration: daily updates, part 2 (decision 2026-12-05)
--
--   1. A reminder at 6 pm India time, Monday to Saturday (never on Sunday), to every team member
--      who has not posted that day's update. It arrives in the app's notification bell.
--   2. Replies notify the other side: a manager's reply notifies the update's author; the author's
--      reply notifies the managers who replied to or acknowledged that update.
-- ══════════════════════════════════════════════════════════════════════════

-- ── 1. The reminder ──────────────────────────────────────────────────────────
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
  -- Sunday is not a working day.
  if extract(isodow from v_day) = 7 then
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
     and not exists (
       select 1 from public.notifications n
        where n.user_id = p.id and n.entity_type = 'daily_update_reminder' and n.entity_id = v_day::text
     );

  get diagnostics v_sent = row_count;
  return v_sent;
end;
$function$;

comment on function public.send_daily_update_reminders(date) is
  'Reminds every team member without an update for the day (default: today in India). Not on Sundays. Run by pg_cron at 18:00 IST.';
revoke all on function public.send_daily_update_reminders(date) from public, anon, authenticated;
grant execute on function public.send_daily_update_reminders(date) to service_role;

-- Finds the reminder sent to a person for a day (the not-exists check above).
create index if not exists notifications_entity_idx
  on public.notifications (entity_type, entity_id, user_id)
  where entity_type is not null;

-- The schedule: 12:30 UTC is 18:00 in India; days 1-6 are Monday to Saturday.
-- Where pg_cron is not available (some local test databases) the function still exists and can be run by hand.
do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
    if exists (select 1 from cron.job where jobname = 'daily-update-reminders') then
      perform cron.unschedule('daily-update-reminders');
    end if;
    perform cron.schedule(
      'daily-update-reminders',
      '30 12 * * 1-6',
      'select public.send_daily_update_reminders()'
    );
  end if;
end
$do$;

-- ── 2. Replies notify the other side ─────────────────────────────────────────
create or replace function public.add_daily_update_reply(p_update_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_update public.daily_updates;
  v_name text;
  v_day text;
  v_preview text;
  v_row public.daily_update_replies;
begin
  if v_uid is null or not public.is_current_user_team_member() then
    raise exception 'Only team members reply to updates.' using errcode = '42501';
  end if;
  select * into v_update from public.daily_updates where id = p_update_id;
  if v_update.id is null or (v_update.user_id <> v_uid and not public.is_current_user_manager()) then
    raise exception 'DAILY_UPDATE_NOT_FOUND: no such update.' using errcode = 'P0002';
  end if;
  if v_body = '' or char_length(v_body) > 2000 then
    raise exception 'DAILY_UPDATE_REPLY_LENGTH: a reply is 1 to 2000 characters.' using errcode = '22023';
  end if;

  v_name := coalesce((select nullif(btrim(full_name), '') from public.profiles where id = v_uid), 'Team member');

  insert into public.daily_update_replies (update_id, author_id, author_name, body)
  values (p_update_id, v_uid, v_name, v_body)
  returning * into v_row;

  v_day := to_char(v_update.work_date, 'Dy FMDD Mon');
  v_preview := case when char_length(v_body) > 140 then left(v_body, 139) || '…' else v_body end;

  if v_update.user_id <> v_uid then
    -- A manager replied: tell the person who wrote the update.
    insert into public.notifications (recipient_role, user_id, title, message, type, link, entity_type, entity_id)
    values (
      'all', v_update.user_id,
      'New reply on your daily update',
      v_name || ' replied on your update for ' || v_day || ': ' || v_preview,
      'info', '/daily-updates', 'daily_update', v_update.id::text
    );
  else
    -- The author replied: tell the managers already in the conversation.
    insert into public.notifications (recipient_role, user_id, title, message, type, link, entity_type, entity_id)
    select 'all', m.id,
           v_name || ' replied on their daily update',
           v_name || ' replied on their update for ' || v_day || ': ' || v_preview,
           'info', '/daily-updates?view=team&date=' || v_update.work_date::text, 'daily_update', v_update.id::text
      from public.profiles m
     where m.id <> v_uid
       and m.role in ('admin', 'moderator')
       and m.disabled_at is null
       and m.removed_at is null
       and (
         m.id = v_update.acknowledged_by
         or exists (select 1 from public.daily_update_replies r where r.update_id = v_update.id and r.author_id = m.id)
       );
  end if;

  return to_jsonb(v_row);
end;
$function$;

revoke all on function public.add_daily_update_reply(uuid, text) from public, anon;
grant execute on function public.add_daily_update_reply(uuid, text) to authenticated, service_role;
