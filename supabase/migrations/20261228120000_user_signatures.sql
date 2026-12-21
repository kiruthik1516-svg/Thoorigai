-- Signatures people keep themselves (User settings > Signature).
--
-- One signature per account, tied to the account (not to a typed name). A team member saves their own; an admin's
-- goes live at once, anyone else's waits for an admin to approve it, and an admin chooses which documents it may
-- appear on (invoice, certificate, attendance log sheet). Replacing an approved signature sends a non-admin's back
-- to waiting. Admins can remove anyone's.
--
-- Nobody writes the table directly: the three functions below check who is asking, write an audit row (never the
-- image) and are the only way in. Reading follows what the documents need: a person reads their own, admins read
-- all, moderators read the approved ones. Staff cannot read anyone else's, as with signatories.
--
-- People with no account (signatories rows loaded by scripts/upload-signatures.mjs) are unchanged.

create table public.user_signatures (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  image text not null check (length(image) <= 400000 and image ~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$'),
  width smallint not null check (width between 1 and 2000),
  height smallint not null check (height between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  for_invoice boolean not null default false,
  for_certificate boolean not null default false,
  for_log_sheet boolean not null default true,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'approved') = (approved_at is not null))
);

comment on table public.user_signatures is
  'A team member''s own signature image (PNG data URL). Written only by save_my_signature, approve_signature and remove_signature.';

alter table public.user_signatures enable row level security;
revoke all on public.user_signatures from anon, authenticated;
grant select on public.user_signatures to authenticated;
grant select, insert, update, delete on public.user_signatures to service_role;

create policy "read own signature" on public.user_signatures for select to authenticated
  using (profile_id = (select auth.uid()));

-- Admins read every signature (to review them); moderators read the approved ones (they print the documents).
create policy "admins and moderators read signatures" on public.user_signatures for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.disabled_at is null and p.removed_at is null
        and (p.role = 'admin' or (p.role = 'moderator' and user_signatures.status = 'approved'))
    )
  );

create policy require_mfa on public.user_signatures as restrictive for all to authenticated
  using ((select guard.mfa_satisfied())) with check ((select guard.mfa_satisfied()));

-- Saves the signed-in person's own signature. Returns 'approved' (an admin's) or 'pending'.
create function public.save_my_signature(p_image text, p_width integer, p_height integer)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_status text;
  v_old public.user_signatures;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  select p.role into v_role from public.profiles p
   where p.id = v_uid and p.disabled_at is null and p.removed_at is null;
  if v_role is null or v_role not in ('admin', 'moderator', 'staff') then
    raise exception using errcode = '42501', message = 'Only an active team member can save a signature';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;
  if p_image is null or length(p_image) > 400000 or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception using errcode = '22023', message = 'The signature must be a PNG image under 400 KB';
  end if;
  if p_width is null or p_height is null or p_width not between 1 and 2000 or p_height not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'The signature image size is not valid';
  end if;

  v_status := case when v_role = 'admin' then 'approved' else 'pending' end;
  select * into v_old from public.user_signatures where profile_id = v_uid;

  insert into public.user_signatures
    (profile_id, image, width, height, status, for_invoice, for_certificate, for_log_sheet, approved_by, approved_at)
  values
    (v_uid, p_image, p_width, p_height, v_status, v_role = 'admin', v_role = 'admin', true,
     case when v_status = 'approved' then v_uid end, case when v_status = 'approved' then now() end)
  on conflict (profile_id) do update
    set image = excluded.image, width = excluded.width, height = excluded.height, status = excluded.status,
        approved_by = excluded.approved_by, approved_at = excluded.approved_at, updated_at = now();

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'user_signatures', v_uid::text, case when v_old.profile_id is null then 'insert' else 'update' end, v_uid,
    case when v_old.profile_id is null then null else pg_catalog.jsonb_build_object(
      'status', v_old.status, 'forInvoice', v_old.for_invoice, 'forCertificate', v_old.for_certificate,
      'forLogSheet', v_old.for_log_sheet) end,
    pg_catalog.jsonb_build_object('status', v_status, 'imageChanged', true, 'width', p_width, 'height', p_height)
  );

  return v_status;
end $function$;

-- An admin approves a signature, and chooses the documents it may appear on. Also changes them later.
create function public.approve_signature(
  p_profile_id uuid, p_for_invoice boolean, p_for_certificate boolean, p_for_log_sheet boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_old public.user_signatures;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_actor and role = 'admin' and disabled_at is null and removed_at is null
  ) then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;
  if p_for_invoice is null or p_for_certificate is null or p_for_log_sheet is null then
    raise exception using errcode = '22023', message = 'Choose where the signature may be used';
  end if;

  select * into v_old from public.user_signatures where profile_id = p_profile_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Signature not found';
  end if;

  update public.user_signatures
     set status = 'approved', for_invoice = p_for_invoice, for_certificate = p_for_certificate,
         for_log_sheet = p_for_log_sheet,
         approved_by = case when v_old.status = 'approved' then v_old.approved_by else v_actor end,
         approved_at = case when v_old.status = 'approved' then v_old.approved_at else now() end
   where profile_id = p_profile_id;

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'user_signatures', p_profile_id::text, 'update', v_actor,
    pg_catalog.jsonb_build_object('status', v_old.status, 'forInvoice', v_old.for_invoice,
      'forCertificate', v_old.for_certificate, 'forLogSheet', v_old.for_log_sheet),
    pg_catalog.jsonb_build_object('status', 'approved', 'forInvoice', p_for_invoice,
      'forCertificate', p_for_certificate, 'forLogSheet', p_for_log_sheet)
  );
end $function$;

-- A person removes their own signature; an admin can remove anyone's (that is how one is rejected).
create function public.remove_signature(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_old public.user_signatures;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not exists (
    select 1 from public.profiles
     where id = v_actor and role in ('admin', 'moderator', 'staff') and disabled_at is null and removed_at is null
       and (id = p_profile_id or role = 'admin')
  ) then
    raise exception using errcode = '42501', message = 'You can only remove your own signature';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;

  delete from public.user_signatures where profile_id = p_profile_id returning * into v_old;
  if not found then
    raise exception using errcode = 'P0002', message = 'Signature not found';
  end if;

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'user_signatures', p_profile_id::text, 'delete', v_actor,
    pg_catalog.jsonb_build_object('status', v_old.status, 'forInvoice', v_old.for_invoice,
      'forCertificate', v_old.for_certificate, 'forLogSheet', v_old.for_log_sheet),
    null
  );
end $function$;

revoke all on function public.save_my_signature(text, integer, integer) from public, anon;
revoke all on function public.approve_signature(uuid, boolean, boolean, boolean) from public, anon;
revoke all on function public.remove_signature(uuid) from public, anon;
grant execute on function public.save_my_signature(text, integer, integer) to authenticated;
grant execute on function public.approve_signature(uuid, boolean, boolean, boolean) to authenticated;
grant execute on function public.remove_signature(uuid) to authenticated;
