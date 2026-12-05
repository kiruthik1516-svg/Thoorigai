-- ══════════════════════════════════════════════════════════════════════════
-- Migration: shared rate limits, private trigger functions, course fees hidden from staff (2026-12-05)
--
--   1. Rate limits are shared by every server instance. Without Upstash, production counted
--      requests in each instance's memory, so a login guesser spread over instances got several
--      times the limit. consume_rate_limit() keeps a sliding-window counter per key in a schema the
--      Data API does not expose; only the server (service role) can call it. The app sends a hash of
--      the key, never an email or IP address. An hourly job removes counters older than an hour.
--   2. Trigger functions cannot be called through the Data API. They error when called directly,
--      but tg__students__guard_changes was executable by signed-out callers (security advisor).
--      Triggers still fire: EXECUTE is only checked when a function is called by name.
--   3. Staff cannot read course prices through the Data API (courses.fee). The app already blanked
--      them; now the database does too. Admins and moderators read whole course rows through
--      manager_courses(), which returns nothing for anyone else (as manager_students() does).
-- ══════════════════════════════════════════════════════════════════════════

-- ── 1. Shared rate limits ────────────────────────────────────────────────────
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.rate_limit_counters (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null,
  previous_hits integer not null default 0
);
revoke all on private.rate_limit_counters from public, anon, authenticated;
comment on table private.rate_limit_counters is
  'One sliding-window counter per hashed rate-limit key: hits in the current window and in the one before.';

create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_window interval;
  v_start timestamptz;
  v_row private.rate_limit_counters%rowtype;
  v_previous integer;
  v_hits integer;
  v_estimate numeric;
begin
  if p_key is null or length(p_key) not between 1 and 200 or p_limit is null or p_limit < 1
     or p_window_seconds is null or p_window_seconds not between 1 and 86400 then
    raise exception 'INVALID_RATE_LIMIT' using errcode = '22023';
  end if;
  v_window := make_interval(secs => p_window_seconds);
  v_start := to_timestamp((floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds)::double precision);

  insert into private.rate_limit_counters (key, window_start, hits, previous_hits)
  values (p_key, v_start, 0, 0)
  on conflict (key) do nothing;
  select * into v_row from private.rate_limit_counters c where c.key = p_key for update;

  if v_row.window_start = v_start then
    v_previous := v_row.previous_hits;
    v_hits := v_row.hits;
  elsif v_row.window_start = v_start - v_window then
    v_previous := v_row.hits;
    v_hits := 0;
  else
    v_previous := 0;
    v_hits := 0;
  end if;

  -- Sliding window: the previous window counts for the part of it still inside the last p_window_seconds.
  v_estimate := v_previous * (1 - extract(epoch from (v_now - v_start)) / p_window_seconds) + v_hits;
  if v_estimate >= p_limit then
    update private.rate_limit_counters c
       set window_start = v_start, hits = v_hits, previous_hits = v_previous
     where c.key = p_key;
    return jsonb_build_object(
      'success', false,
      'retryAfterSeconds', greatest(1, ceil(extract(epoch from (v_start + v_window - v_now))))::integer
    );
  end if;

  update private.rate_limit_counters c
     set window_start = v_start, hits = v_hits + 1, previous_hits = v_previous
   where c.key = p_key;
  return jsonb_build_object('success', true, 'retryAfterSeconds', 0);
end
$function$;

comment on function public.consume_rate_limit(text, integer, integer) is
  'Counts one request against a hashed key; returns {success, retryAfterSeconds}. Server (service role) only.';
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- Old counters are removed every hour (the longest window is 15 minutes). pg_cron is installed by
-- 20261208120000_daily_update_reminders; creating it again re-runs Supabase's pg_cron grant hook,
-- which fails. Where pg_cron is not installed (some local test databases) nothing is scheduled.
do $do$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'rate-limit-cleanup') then
      perform cron.unschedule('rate-limit-cleanup');
    end if;
    perform cron.schedule(
      'rate-limit-cleanup',
      '17 * * * *',
      $job$delete from private.rate_limit_counters where window_start < now() - interval '1 hour'$job$
    );
  end if;
end
$do$;

-- ── 2. Trigger functions are not callable through the API ───────────────────
do $do$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prorettype = 'pg_catalog.trigger'::pg_catalog.regtype
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_function);
  end loop;
end
$do$;

-- ── 3. Course fees are for admins and moderators ─────────────────────────────
revoke select on public.courses from anon, authenticated;
grant select (id, name, duration, description, gst_inclusive, created_at, updated_at, category_id)
  on public.courses to authenticated;

create or replace function public.manager_courses()
returns setof public.courses
language sql
stable
security definer
set search_path = ''
as $function$
  select c.* from public.courses c where (select public.is_current_user_manager())
$function$;

comment on function public.manager_courses() is
  'Whole course rows, fees included, for admins and moderators; empty for everyone else. Filter, sort and page it like the table.';
revoke all on function public.manager_courses() from public, anon;
grant execute on function public.manager_courses() to authenticated, service_role;
