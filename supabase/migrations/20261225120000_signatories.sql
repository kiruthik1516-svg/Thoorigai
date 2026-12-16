-- Signature images printed on invoices and certificates.
--
-- Only admins and moderators (the roles that print these documents) can read them, and nobody signed in can
-- change them: rows are written with the server key by scripts/upload-signatures.mjs. The images are data in
-- this table, not files in the repository or on the public site.

create table public.signatories (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (btrim(name) <> '' and length(name) <= 100),
  document text not null check (document in ('invoice', 'certificate')),
  image text not null check (length(image) <= 400000 and image ~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$'),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

alter table public.signatories enable row level security;
revoke all on public.signatories from anon, authenticated;
grant select on public.signatories to authenticated;
grant select, insert, update, delete on public.signatories to service_role;

create policy "admins and moderators read signatures" on public.signatories for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.disabled_at is null and p.role in ('admin', 'moderator')
    )
  );

create policy require_mfa on public.signatories as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));
