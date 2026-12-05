-- ══════════════════════════════════════════════════════════════════════════
-- Migration: no direct writes around the guarded functions (2026-12-05)
--
--   1. Certificates and verification codes are written only by issue_certificate and the payment
--      functions (security definer). Signed-in users could also insert both tables straight
--      through the Data API, so a moderator could create a certificate for an unpaid student, with
--      any name, course or number, and give it a code the public verify page shows as valid.
--      INSERT is revoked and the two insert policies are dropped.
--   2. A course material's file must sit in its own course's folder ("<course_id>/…"). The
--      download route signs the stored path with the service client, so a trainer limited to one
--      course could add a record in their course pointing at another course's file. After upload
--      only the title and type can change, and "uploaded by" must be the uploader.
--   3. Invite codes created through the API must look like the app's own (ROLE-XXXX-XXXX with
--      the role's prefix), be unused, name their creator and expire within 30 days.
-- ══════════════════════════════════════════════════════════════════════════

-- 1. Certificates and verification codes.
revoke insert on public.certificates from anon, authenticated;
revoke insert on public.verifiable_documents from anon, authenticated;
drop policy if exists "Certificates insert policy" on public.certificates;
drop policy if exists verifiable_documents_admin_insert on public.verifiable_documents;

-- 2. Course materials.
alter table public.course_materials
  add constraint course_materials_path_in_course
  check (storage_path like course_id || '/%' and position('..' in storage_path) = 0);

revoke update on public.course_materials from anon, authenticated;
grant update (title, type) on public.course_materials to authenticated;

drop policy if exists materials_insert_assigned on public.course_materials;
create policy materials_insert_assigned on public.course_materials
  for insert to authenticated
  with check (
    (select public.can_access_course(course_id))
    and uploaded_by = (select auth.uid())
  );

-- 3. Invite codes.
drop policy if exists "Admins can create invite codes" on public.invite_codes;
create policy "Admins can create invite codes" on public.invite_codes
  for insert to authenticated
  with check (
    ((select public.is_current_user_admin()) or (role = 'staff' and (select public.is_current_user_manager())))
    and created_by = (select auth.uid())
    and coalesce(is_used, false) = false
    and used_by_user_id is null
    and used_at is null
    and expires_at <= now() + interval '30 days 5 minutes'
    and code ~ ('^' || case role when 'admin' then 'ADMIN' when 'moderator' then 'MOD' else 'STAFF' end
                || '-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$')
  );
