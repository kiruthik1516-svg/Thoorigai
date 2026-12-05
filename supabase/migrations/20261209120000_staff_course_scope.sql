-- ══════════════════════════════════════════════════════════════════════════
-- Migration: staff see every course by default (decision 2026-12-05)
--
--   Until now staff saw only the courses assigned to them in course_trainers, and most staff had none,
--   so their pages were empty. Now each profile has a course scope:
--     'all'       every course and student (the default; fees stay hidden from staff as before)
--     'assigned'  only the courses assigned in Settings > Trainers (for a guest or part-time trainer)
--   Admins and moderators always see every course. Assignments still decide who gets course notifications.
--
--   Every row-level rule that limits staff by course goes through can_access_course or
--   can_access_course_name, so changing those two functions changes them all.
--   Only admins and moderators change the scope, through admin_set_course_scope; signed-in users can
--   update only their name, contact details and metadata (column grants), so staff cannot widen their own.
-- ══════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column course_scope text not null default 'all'
  constraint profiles_course_scope_check check (course_scope in ('all', 'assigned'));

comment on column public.profiles.course_scope is
  'Staff only: all = every course; assigned = only courses in course_trainers. Changed through admin_set_course_scope().';

create or replace function public.can_access_course(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and p.disabled_at is null
       and (
         p.role in ('admin', 'moderator')
         or (p.role = 'staff' and (
           p.course_scope = 'all'
           or exists (
             select 1 from public.course_trainers ct where ct.trainer_id = p.id and ct.course_id = p_course_id
           )
         ))
       )
  )
$function$;

create or replace function public.can_access_course_name(p_course_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and p.disabled_at is null
       and (
         p.role in ('admin', 'moderator')
         or (p.role = 'staff' and (
           p.course_scope = 'all'
           or exists (
             select 1
               from public.course_trainers ct
               join public.courses c on c.id = ct.course_id
              where ct.trainer_id = p.id
                and lower(btrim(c.name)) = lower(btrim(p_course_name))
           )
         ))
       )
  )
$function$;

-- ── Managers set a staff member's scope ──────────────────────────────────────
create or replace function public.admin_set_course_scope(p_user_id uuid, p_scope text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_actor_role text;
  v_target_role text;
  v_removed timestamptz;
  v_old text;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  select role into v_actor_role from public.profiles where id = v_actor and disabled_at is null;
  if v_actor_role is null or v_actor_role not in ('admin', 'moderator') then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;
  if p_scope is null or p_scope not in ('all', 'assigned') then
    raise exception using errcode = '22023', message = 'Course access is either all courses or assigned courses only';
  end if;

  select role, removed_at, course_scope into v_target_role, v_removed, v_old
    from public.profiles where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found';
  end if;
  if v_removed is not null then
    raise exception using errcode = '22023', message = 'This account was permanently removed';
  end if;
  -- Same rule as other account changes: moderators manage staff and pending accounts only.
  if v_actor_role = 'moderator' and v_target_role not in ('staff', 'pending') then
    raise exception using errcode = '42501', message = 'Only admins can manage admin and moderator accounts';
  end if;

  if v_old is distinct from p_scope then
    update public.profiles set course_scope = p_scope where id = p_user_id;
  end if;
end
$function$;

comment on function public.admin_set_course_scope(uuid, text) is
  'Sets which courses a staff member sees (all, or assigned only). Admins: anyone; moderators: staff and pending accounts.';
revoke all on function public.admin_set_course_scope(uuid, text) from public, anon;
grant execute on function public.admin_set_course_scope(uuid, text) to authenticated, service_role;
