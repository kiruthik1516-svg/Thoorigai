-- Keep audit attribution when an account is deleted.
--
-- audit_log.changed_by referenced profiles with NO ACTION, so an account with
-- audit history could never be deleted, and deleting the link would leave the
-- Audit Log unable to say who made a change. Each entry now stores the actor's
-- name and role at the time of the change; deleting an account clears only
-- the id and the stored name keeps the history readable.

alter table public.audit_log
  add column if not exists changed_by_name text,
  add column if not exists changed_by_role text;

comment on column public.audit_log.changed_by_name is
  'Actor full name when the entry was written; survives deletion of the account.';
comment on column public.audit_log.changed_by_role is
  'Actor role when the entry was written; survives deletion of the account.';

-- Fill the snapshot on every new entry, whichever function writes it.
create or replace function public.tg__audit_log__snapshot_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_role text;
begin
  if new.changed_by is not null and (new.changed_by_name is null or new.changed_by_role is null) then
    select p.full_name, p.role into v_name, v_role
    from public.profiles as p
    where p.id = new.changed_by;
    new.changed_by_name := coalesce(new.changed_by_name, v_name);
    new.changed_by_role := coalesce(new.changed_by_role, v_role);
  end if;
  return new;
end $$;

revoke execute on function public.tg__audit_log__snapshot_actor() from public, anon, authenticated;

drop trigger if exists _050_snapshot_actor on public.audit_log;
create trigger _050_snapshot_actor
before insert on public.audit_log
for each row execute function public.tg__audit_log__snapshot_actor();

-- Backfill existing entries. This only adds the snapshot; no recorded change
-- is altered.
update public.audit_log as a
set changed_by_name = p.full_name,
    changed_by_role = p.role
from public.profiles as p
where p.id = a.changed_by
  and a.changed_by_name is null;

-- Deleting an account now keeps its entries and clears only the id.
alter table public.audit_log drop constraint if exists audit_log_changed_by_fkey;
alter table public.audit_log
  add constraint audit_log_changed_by_fkey
  foreign key (changed_by) references public.profiles (id) on delete set null;

notify pgrst, 'reload schema';
