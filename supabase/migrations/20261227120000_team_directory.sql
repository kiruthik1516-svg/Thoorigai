-- The team directory: who can be named as a mentor or an authorized signatory on a document.
--
-- Staff may read only their own profile row, so a screen run by staff cannot list the team. profile_display_names
-- answers for ids it is given; this answers for the whole team, and returns nothing but id, name and role of the
-- people who can sign in (admins, moderators and staff that are not disabled or removed), only to such a person.

create function public.team_directory()
returns table (id uuid, full_name text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.role
  from public.profiles as p
  where p.role in ('admin', 'moderator', 'staff')
    and p.disabled_at is null
    and p.removed_at is null
    and exists (
      select 1
      from public.profiles as me
      where me.id = (select auth.uid())
        and me.role in ('admin', 'moderator', 'staff')
        and me.disabled_at is null
        and me.removed_at is null
    )
  order by p.full_name, p.id
$$;

comment on function public.team_directory() is
  'Id, name and role of the active team (admin, moderator, staff), for a signed-in active team member only.';

revoke all on function public.team_directory() from public, anon;
grant execute on function public.team_directory() to authenticated;
