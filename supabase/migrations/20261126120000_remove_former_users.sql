-- ══════════════════════════════════════════════════════════════════════════
-- Migration: permanently remove a former user (a disabled account that will never return)
--
-- Accounts are still never hard-deleted: audit_log.changed_by (and other history) point at the
-- profile, and deleting it would erase who did what. Removing keeps the profile row but clears
-- everything personal about it, releases the sign-in email (the route renames the auth user), and
-- takes the person out of trainer lists and notifications.
--
--   * Only an admin can remove, never themselves, and only an account that is already disabled.
--   * Removing is idempotent so a half-finished removal (auth step failed) can be retried.
--   * A removed account can no longer be re-enabled; the person registers again as someone new.
-- ══════════════════════════════════════════════════════════════════════════

alter table public.profiles add column if not exists removed_at timestamptz;
alter table public.profiles add column if not exists removed_by uuid;

comment on column public.profiles.removed_at is 'Set when an admin permanently removes a disabled account: personal details are cleared, the sign-in email is released, and the account can never be re-enabled.';

create or replace function public.admin_remove_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_disabled timestamptz;
  v_removed timestamptz;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not exists (select 1 from public.profiles where id = v_actor and role = 'admin' and disabled_at is null) then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;
  if p_user_id = v_actor then
    raise exception using errcode = '22023', message = 'You cannot remove your own account';
  end if;

  select disabled_at, removed_at into v_disabled, v_removed from public.profiles where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found';
  end if;
  if v_removed is not null then
    return; -- already removed; lets a retry finish the sign-in step
  end if;
  if v_disabled is null then
    raise exception using errcode = '22023', message = 'Disable the account before removing it';
  end if;

  update public.profiles
     set full_name = 'Former staff member',
         contact_details = '{}'::jsonb,
         metadata = '{}'::jsonb,
         role = 'pending',
         removed_at = now(),
         removed_by = v_actor
   where id = p_user_id;

  -- A person who left is not a trainer any more and has no inbox to keep.
  delete from public.course_trainers where trainer_id = p_user_id;
  delete from public.notification_reads where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'profiles', p_user_id, 'update', v_actor,
    pg_catalog.jsonb_build_object('removed', false),
    pg_catalog.jsonb_build_object('removed', true)
  );
end $function$;

revoke all on function public.admin_remove_user(uuid) from public, anon;
grant execute on function public.admin_remove_user(uuid) to authenticated;

-- A removed account cannot be brought back (its sign-in email has been released).
create or replace function public.admin_set_user_disabled(p_user_id uuid, p_disabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_was timestamptz;
  v_removed timestamptz;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if p_user_id = v_actor then
    raise exception using errcode = '22023', message = 'You cannot disable your own account';
  end if;
  if not exists (select 1 from public.profiles where id = v_actor and role = 'admin' and disabled_at is null) then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;

  select disabled_at, removed_at into v_was, v_removed from public.profiles where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found';
  end if;
  if v_removed is not null then
    raise exception using errcode = '22023', message = 'This account was permanently removed';
  end if;

  if p_disabled then
    -- Takes the role-change lock and enforces "at least one admin must remain".
    perform public.admin_change_profile_role(p_user_id, 'pending');
    update public.profiles
       set disabled_at = coalesce(disabled_at, now()), disabled_by = coalesce(disabled_by, v_actor)
     where id = p_user_id;
  else
    update public.profiles set disabled_at = null, disabled_by = null where id = p_user_id;
  end if;

  if (v_was is null) = p_disabled then
    insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
    values (
      'profiles', p_user_id, 'update', v_actor,
      pg_catalog.jsonb_build_object('disabled', v_was is not null),
      pg_catalog.jsonb_build_object('disabled', p_disabled)
    );
  end if;
end $function$;

revoke all on function public.admin_set_user_disabled(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_disabled(uuid, boolean) to authenticated;
