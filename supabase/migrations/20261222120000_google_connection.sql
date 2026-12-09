-- ══════════════════════════════════════════════════════════════════════════
-- Migration: the one Google account the dashboard works through
--
--   Course materials and assessment results will live in the academy's master Google account (Drive and
--   Forms). An admin signs in to Google once; this table records which account is connected and whether
--   the login still works. The login itself (a refresh token) is kept in Supabase Vault, never in a
--   normal table, and is read only by the server through the functions below (service role only).
--
--   Exactly one connection can exist. Admins can see its status; nobody can write to the table directly.
-- ══════════════════════════════════════════════════════════════════════════

create table public.google_connection (
  id uuid primary key default gen_random_uuid(),
  -- Always true: with the unique constraint it keeps the table to a single row.
  singleton boolean not null default true,
  account_email text not null check (char_length(btrim(account_email)) > 0),
  scopes text[] not null default '{}',
  -- The Vault secret that holds the refresh token.
  token_secret_id uuid not null,
  status text not null default 'connected' check (status in ('connected', 'needs_reconnect')),
  last_error text check (char_length(last_error) <= 500),
  last_checked_at timestamptz,
  connected_by uuid references public.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint google_connection_single unique (singleton),
  constraint google_connection_singleton_true check (singleton)
);

comment on table public.google_connection is
  'The single connected Google account. The refresh token lives in Vault (token_secret_id). Written only through the google_* functions.';

create index google_connection_connected_by_idx on public.google_connection (connected_by)
  where connected_by is not null;

alter table public.google_connection enable row level security;

revoke all on public.google_connection from anon, authenticated;
-- The secret's id stays server-side: admins read everything else.
grant select (id, account_email, scopes, status, last_error, last_checked_at, connected_by, connected_at, updated_at)
  on public.google_connection to authenticated;
grant all on public.google_connection to service_role;

create policy google_connection_admin_read on public.google_connection
  for select to authenticated
  using ((select public.is_current_user_admin()));

-- Connecting, reconnecting and disconnecting show up in the audit log.
create trigger audit_google_connection_trigger
  after insert or update or delete on public.google_connection
  for each row execute function public.audit_log_trigger_function();

-- ── Server-only functions ────────────────────────────────────────────────────
-- Save (or replace) the connection and its refresh token.
create or replace function public.google_save_connection(
  p_account_email text,
  p_scopes text[],
  p_refresh_token text,
  p_connected_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret_id uuid;
begin
  if p_refresh_token is null or btrim(p_refresh_token) = '' then
    raise exception 'A refresh token is required' using errcode = '22023';
  end if;

  select token_secret_id into v_secret_id from public.google_connection;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(p_refresh_token, 'google_refresh_token', 'Refresh token for the connected Google account');
    insert into public.google_connection (account_email, scopes, token_secret_id, connected_by)
    values (p_account_email, coalesce(p_scopes, '{}'), v_secret_id, p_connected_by);
  else
    perform vault.update_secret(v_secret_id, p_refresh_token);
    update public.google_connection
       set account_email = p_account_email,
           scopes = coalesce(p_scopes, '{}'),
           status = 'connected',
           last_error = null,
           last_checked_at = now(),
           connected_by = p_connected_by,
           connected_at = now(),
           updated_at = now();
  end if;

  return v_secret_id;
end;
$function$;

-- The refresh token, or null when nothing is connected.
create or replace function public.google_refresh_token()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select s.decrypted_secret
    from public.google_connection c
    join vault.decrypted_secrets s on s.id = c.token_secret_id;
$function$;

-- Record that a check worked or that Google refused the login.
create or replace function public.google_mark_status(p_status text, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_status not in ('connected', 'needs_reconnect') then
    raise exception 'Unknown status %', p_status using errcode = '22023';
  end if;
  update public.google_connection
     set status = p_status,
         last_error = case when p_status = 'connected' then null else left(p_error, 500) end,
         last_checked_at = now(),
         updated_at = now();
end;
$function$;

-- Remove the connection and delete the stored token.
create or replace function public.google_disconnect()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret_id uuid;
begin
  select token_secret_id into v_secret_id from public.google_connection;
  delete from public.google_connection;
  if v_secret_id is not null then
    delete from vault.secrets where id = v_secret_id;
  end if;
end;
$function$;

revoke all on function public.google_save_connection(text, text[], text, uuid) from public, anon, authenticated;
revoke all on function public.google_refresh_token() from public, anon, authenticated;
revoke all on function public.google_mark_status(text, text) from public, anon, authenticated;
revoke all on function public.google_disconnect() from public, anon, authenticated;
grant execute on function public.google_save_connection(text, text[], text, uuid) to service_role;
grant execute on function public.google_refresh_token() to service_role;
grant execute on function public.google_mark_status(text, text) to service_role;
grant execute on function public.google_disconnect() to service_role;
