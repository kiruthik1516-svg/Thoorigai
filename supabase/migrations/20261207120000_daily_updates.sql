-- ══════════════════════════════════════════════════════════════════════════
-- Migration: daily updates, a team work log (decision 2026-12-04)
--
--   Every admin, moderator and staff member posts one update a day: what they did (required),
--   their plan for tomorrow, and blockers; or marks the day as leave.
--   Admins and moderators read everyone's updates, acknowledge them and reply.
--   Staff read only their own (and the replies to them).
--   An update can be written or changed on its day and the day after (India time); then it is locked.
--   "What I did" starts as a draft built from the person's own activity in the audit log;
--   the counts are stored with the update so it reads the same later.
--
-- Clients only read these tables. Every write goes through the functions below, which check
-- who is writing, the edit window, and the fields a person may set.
-- ══════════════════════════════════════════════════════════════════════════

-- ── Helpers ──────────────────────────────────────────────────────────────────
create or replace function public.current_india_date()
returns date
language sql
stable
set search_path = ''
as $function$
  select (now() at time zone 'Asia/Kolkata')::date;
$function$;

comment on function public.current_india_date() is 'Today in India (the academy''s working calendar).';
grant execute on function public.current_india_date() to authenticated, service_role;

-- Signed in with a working role: admin, moderator or staff, not disabled or removed.
create or replace function public.is_current_user_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles
     where id = (select auth.uid())
       and role in ('admin', 'moderator', 'staff')
       and disabled_at is null
       and removed_at is null
  );
$function$;

revoke all on function public.is_current_user_team_member() from public, anon;
grant execute on function public.is_current_user_team_member() to authenticated, service_role;

-- ── Tables ───────────────────────────────────────────────────────────────────
create table public.daily_updates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_date date not null,
  status text not null default 'posted' check (status in ('posted', 'leave')),
  done text not null default '' check (char_length(done) <= 4000),
  next_plan text not null default '' check (char_length(next_plan) <= 2000),
  blockers text not null default '' check (char_length(blockers) <= 2000),
  -- Counts from the audit log for that day, as they were when the update was saved.
  activity jsonb not null default '{}'::jsonb,
  acknowledged_by uuid references public.profiles (id) on delete set null,
  -- Staff cannot read managers' profiles, so the name is kept with the acknowledgement.
  acknowledged_by_name text,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_updates_one_per_day unique (user_id, work_date),
  constraint daily_updates_done_required check (status = 'leave' or char_length(btrim(done)) > 0)
);

comment on table public.daily_updates is
  'One work-log entry per person per day. Written only through save_daily_update().';

create index daily_updates_work_date_idx on public.daily_updates (work_date);
create index daily_updates_acknowledged_by_idx on public.daily_updates (acknowledged_by)
  where acknowledged_by is not null;

create table public.daily_update_replies (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.daily_updates (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

comment on table public.daily_update_replies is
  'Replies on a daily update, by managers or the update''s author. Written only through add_daily_update_reply().';

create index daily_update_replies_update_idx on public.daily_update_replies (update_id, created_at);
create index daily_update_replies_author_idx on public.daily_update_replies (author_id);

-- The draft reads one person's audit rows for one day; this also speeds up the per-user audit filter.
create index if not exists audit_log_changed_by_idx on public.audit_log (changed_by, changed_at desc);

-- ── Access: read-only for clients ────────────────────────────────────────────
alter table public.daily_updates enable row level security;
alter table public.daily_update_replies enable row level security;

revoke all on public.daily_updates, public.daily_update_replies from anon, authenticated;
grant select on public.daily_updates, public.daily_update_replies to authenticated;
grant all on public.daily_updates, public.daily_update_replies to service_role;

create policy daily_updates_read on public.daily_updates
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_current_user_manager()));

create policy daily_update_replies_read on public.daily_update_replies
  for select to authenticated
  using (
    exists (
      select 1 from public.daily_updates u
       where u.id = update_id
         and (u.user_id = (select auth.uid()) or (select public.is_current_user_manager()))
    )
  );

-- ── The draft: what the signed-in person did in the app that day ─────────────
create or replace function public.my_daily_activity(p_work_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_day date := coalesce(p_work_date, public.current_india_date());
  v_from timestamptz := v_day::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (v_day + 1)::timestamp at time zone 'Asia/Kolkata';
  v_result jsonb;
begin
  if v_uid is null or not public.is_current_user_team_member() then
    raise exception 'Only team members have a daily activity.' using errcode = '42501';
  end if;

  with mine as (
    select table_name, action, record_id, new_values
      from public.audit_log
     where changed_by = v_uid and changed_at >= v_from and changed_at < v_to
  )
  select jsonb_build_object(
    'attendanceMarks', count(*) filter (where table_name = 'attendance' and action in ('insert', 'update')),
    'attendanceStudents', count(distinct new_values ->> 'student_id')
      filter (where table_name = 'attendance' and action in ('insert', 'update')),
    'attendanceCourses', coalesce((
      select jsonb_agg(c.name order by c.name)
        from public.courses c
       where c.id::text in (
         select distinct m.new_values ->> 'course_id' from mine m
          where m.table_name = 'attendance' and m.action in ('insert', 'update')
       )
    ), '[]'::jsonb),
    'studentsAdded', count(*) filter (where table_name = 'students' and action = 'insert'),
    'studentsUpdated', count(distinct record_id) filter (where table_name = 'students' and action = 'update'),
    'paymentsRecorded', count(*) filter (where table_name = 'payments' and action = 'insert'),
    'assessmentsCreated', count(*) filter (where table_name = 'assessments' and action = 'insert'),
    'scoresEntered', count(distinct record_id)
      filter (where table_name = 'assessment_results' and action in ('insert', 'update')),
    'materialsAdded', count(*) filter (where table_name = 'course_materials' and action = 'insert'),
    'certificatesIssued', count(*) filter (where table_name = 'certificates' and action = 'insert')
  )
    into v_result
    from mine;

  return v_result;
end;
$function$;

comment on function public.my_daily_activity(date) is
  'Counts of the caller''s own changes on one India day, for the daily update draft. Never another person''s.';
revoke all on function public.my_daily_activity(date) from public, anon;
grant execute on function public.my_daily_activity(date) to authenticated, service_role;

-- ── Save (create or edit) the caller's update for today or yesterday ─────────
create or replace function public.save_daily_update(
  p_work_date date,
  p_status text,
  p_done text,
  p_next_plan text default '',
  p_blockers text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_today date := public.current_india_date();
  v_status text := coalesce(p_status, 'posted');
  v_done text := btrim(coalesce(p_done, ''));
  v_next text := btrim(coalesce(p_next_plan, ''));
  v_blockers text := btrim(coalesce(p_blockers, ''));
  v_row public.daily_updates;
begin
  if v_uid is null or not public.is_current_user_team_member() then
    raise exception 'Only team members post daily updates.' using errcode = '42501';
  end if;
  if p_work_date is null or p_work_date not in (v_today, v_today - 1) then
    raise exception 'DAILY_UPDATE_LOCKED: updates can be written on their day and the day after.'
      using errcode = '22023';
  end if;
  if v_status not in ('posted', 'leave') then
    raise exception 'Unknown status %.', v_status using errcode = '22023';
  end if;
  if v_status = 'posted' and v_done = '' then
    raise exception 'DAILY_UPDATE_EMPTY: say what you did today.' using errcode = '22023';
  end if;
  if v_status = 'leave' then
    v_next := '';
    v_blockers := '';
  end if;

  insert into public.daily_updates as d (user_id, work_date, status, done, next_plan, blockers, activity)
  values (
    v_uid, p_work_date, v_status, v_done, v_next, v_blockers,
    case when v_status = 'posted' then public.my_daily_activity(p_work_date) else '{}'::jsonb end
  )
  on conflict (user_id, work_date) do update
     set status = excluded.status,
         done = excluded.done,
         next_plan = excluded.next_plan,
         blockers = excluded.blockers,
         activity = excluded.activity,
         updated_at = now(),
         -- A changed update needs a fresh look from a manager.
         acknowledged_by = case when (d.status, d.done, d.next_plan, d.blockers)
             is not distinct from (excluded.status, excluded.done, excluded.next_plan, excluded.blockers)
           then d.acknowledged_by end,
         acknowledged_by_name = case when (d.status, d.done, d.next_plan, d.blockers)
             is not distinct from (excluded.status, excluded.done, excluded.next_plan, excluded.blockers)
           then d.acknowledged_by_name end,
         acknowledged_at = case when (d.status, d.done, d.next_plan, d.blockers)
             is not distinct from (excluded.status, excluded.done, excluded.next_plan, excluded.blockers)
           then d.acknowledged_at end
  returning * into v_row;

  return to_jsonb(v_row);
end;
$function$;

comment on function public.save_daily_update(date, text, text, text, text) is
  'Creates or edits the caller''s own daily update for today or yesterday (India time).';
revoke all on function public.save_daily_update(date, text, text, text, text) from public, anon;
grant execute on function public.save_daily_update(date, text, text, text, text) to authenticated, service_role;

-- ── Managers acknowledge someone else's update ───────────────────────────────
create or replace function public.acknowledge_daily_update(p_update_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.daily_updates;
begin
  if v_uid is null or not public.is_current_user_manager() then
    raise exception 'Only admins and moderators acknowledge updates.' using errcode = '42501';
  end if;

  update public.daily_updates
     set acknowledged_by = v_uid,
         acknowledged_by_name = coalesce((select nullif(btrim(full_name), '') from public.profiles where id = v_uid), 'A manager'),
         acknowledged_at = now()
   where id = p_update_id and user_id <> v_uid
  returning * into v_row;

  if v_row.id is null then
    raise exception 'DAILY_UPDATE_NOT_FOUND: no such update from someone else.' using errcode = 'P0002';
  end if;
  return to_jsonb(v_row);
end;
$function$;

revoke all on function public.acknowledge_daily_update(uuid) from public, anon;
grant execute on function public.acknowledge_daily_update(uuid) to authenticated, service_role;

-- ── Replies: managers, or the person who wrote the update ────────────────────
create or replace function public.add_daily_update_reply(p_update_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_owner uuid;
  v_row public.daily_update_replies;
begin
  if v_uid is null or not public.is_current_user_team_member() then
    raise exception 'Only team members reply to updates.' using errcode = '42501';
  end if;
  select user_id into v_owner from public.daily_updates where id = p_update_id;
  if v_owner is null or (v_owner <> v_uid and not public.is_current_user_manager()) then
    raise exception 'DAILY_UPDATE_NOT_FOUND: no such update.' using errcode = 'P0002';
  end if;
  if v_body = '' or char_length(v_body) > 2000 then
    raise exception 'DAILY_UPDATE_REPLY_LENGTH: a reply is 1 to 2000 characters.' using errcode = '22023';
  end if;

  insert into public.daily_update_replies (update_id, author_id, author_name, body)
  values (
    p_update_id, v_uid,
    coalesce((select nullif(btrim(full_name), '') from public.profiles where id = v_uid), 'Team member'),
    v_body
  )
  returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;

revoke all on function public.add_daily_update_reply(uuid, text) from public, anon;
grant execute on function public.add_daily_update_reply(uuid, text) to authenticated, service_role;
