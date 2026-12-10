-- Multi-factor sign-in, enforced in the database.
--
-- Once an account has a verified authenticator app, a session that has not entered its code (aal1) can
-- read its own profile row and nothing else. Without this, someone with only the password could skip
-- the app and call the Data API or Storage directly.
--
-- Accounts without an authenticator are unaffected, so applying this before anyone sets one up changes
-- nothing. The app is what makes admins and moderators set one up (lib/auth/mfa.ts).
--
-- Emergency rollback of the request check:
--   alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
--
-- A new table in `public` needs the same `require_mfa` policy; supabase/tests/mfa_enforcement.test.sql
-- fails until it has one.

-- The server key writes profiles and the audit log (MFA set-up and reset are recorded there).
-- Production already allows this; a freshly built database does not until it is granted.
grant select, insert, update on public.profiles to service_role;
grant insert on public.audit_log to service_role;

create schema if not exists guard;
revoke all on schema guard from public;
grant usage on schema guard to anon, authenticated, service_role;

create or replace function guard.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    );
$$;
revoke all on function guard.mfa_satisfied() from public;
grant execute on function guard.mfa_satisfied() to authenticated, service_role;

-- Runs before every Data API request, including calls to SECURITY DEFINER functions, which row
-- security does not cover.
create or replace function guard.check_request()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return;
  end if;
  if guard.mfa_satisfied() then
    return;
  end if;
  -- The app reads the caller's own profile before asking for the code. The policies below limit that to
  -- their own row and return nothing from embedded tables.
  if current_setting('request.method', true) in ('GET', 'HEAD')
    and current_setting('request.path', true) ~ '^(/rest/v1)?/profiles$' then
    return;
  end if;
  raise exception using errcode = '42501', message = 'Multi-factor authentication is required';
end;
$$;
revoke all on function guard.check_request() from public;
grant execute on function guard.check_request() to anon, authenticated, service_role;

do $$
declare
  v_table text;
begin
  for v_table in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'profiles'
    order by c.relname
  loop
    execute format(
      'create policy require_mfa on public.%I as restrictive for all to authenticated '
      'using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()))',
      v_table
    );
  end loop;
end;
$$;

create policy require_mfa on public.profiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or (select guard.mfa_satisfied()));
create policy require_mfa_insert on public.profiles as restrictive for insert to authenticated
  with check ((select guard.mfa_satisfied()));
create policy require_mfa_update on public.profiles as restrictive for update to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));
create policy require_mfa_delete on public.profiles as restrictive for delete to authenticated
  using ((select guard.mfa_satisfied()));

create policy require_mfa on storage.objects as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));

alter role authenticator set pgrst.db_pre_request = 'guard.check_request';
notify pgrst, 'reload config';
