-- ══════════════════════════════════════════════════════════════════════════
-- Migration: role hierarchy Admin > Moderator > Staff (decision 2026-12-04)
--
--   admin      everything (unchanged). At least one active admin must remain.
--   moderator  day-to-day operations on EVERY course: students (no delete), record payments (no
--              cancelling, no fee changes), courses (no delete), issue certificates (no revoking),
--              attendance, assessments, materials, reports, categories, skills, trainer
--              assignments, and STAFF accounts only (invite, approve, disable, edit).
--   staff      unchanged: only the courses they are assigned to.
--
-- Admin-only stays: deleting students and courses, cancelling payments, changing a fee, revoking
-- certificates, permanently removing users, audit log, GST/tax, brand, and granting or changing
-- the admin and moderator roles. These are enforced here as well as in lib/auth/permissions.ts.
-- Function bodies below are the previous definitions with only their role checks changed.
-- ══════════════════════════════════════════════════════════════════════════

-- ── The new role ─────────────────────────────────────────────────────────────
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'moderator', 'staff', 'pending'));

alter table public.invite_codes drop constraint invite_codes_role_check;
alter table public.invite_codes
  add constraint invite_codes_role_check check (role in ('staff', 'moderator', 'admin'));

-- ── Helper: admin or moderator (active account), or the service role ─────────
create or replace function public.is_current_user_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    coalesce((select auth.jwt() ->> 'role') = 'service_role', false)
    or exists (
      select 1 from public.profiles
       where id = (select auth.uid()) and role in ('admin', 'moderator') and disabled_at is null
    );
$function$;

comment on function public.is_current_user_manager() is
  'True for an active admin or moderator (or the service role). Admin-only rules use is_current_user_admin().';
revoke all on function public.is_current_user_manager() from public, anon;
grant execute on function public.is_current_user_manager() to authenticated, service_role;

-- ── Role changes: admins change anyone; moderators only between staff and pending ──
create or replace function public.admin_change_profile_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_actor_role text;
  v_old_role text;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if p_role not in ('admin', 'moderator', 'staff', 'pending') then
    raise exception using errcode = '22023', message = 'Invalid profile role. Allowed: admin, moderator, staff, pending';
  end if;
  if p_user_id = v_actor then
    raise exception using errcode = '22023', message = 'You cannot change your own role';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('admin-profile-role-change'));
  select role into v_actor_role from public.profiles where id = v_actor and disabled_at is null;
  if v_actor_role is null or v_actor_role not in ('admin', 'moderator') then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;

  select role into v_old_role from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found';
  end if;

  if v_actor_role = 'moderator'
    and (v_old_role not in ('staff', 'pending') or p_role not in ('staff', 'pending')) then
    raise exception using errcode = '42501', message = 'Only admins can grant or change the admin and moderator roles';
  end if;

  if v_old_role = p_role then
    return;
  end if;

  if v_old_role = 'admin' and p_role <> 'admin'
    and (select count(*) from public.profiles where role = 'admin' and disabled_at is null) <= 1 then
    raise exception using errcode = '23514', message = 'At least one admin account must remain';
  end if;

  -- Lets check_profile_role_unchanged accept this change; the rules above already ran.
  perform pg_catalog.set_config('app.profile_role_change', 'on', true);
  update public.profiles set role = p_role where id = p_user_id;
  perform pg_catalog.set_config('app.profile_role_change', 'off', true);

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'profiles',
    p_user_id,
    'update',
    v_actor,
    pg_catalog.jsonb_build_object('role', v_old_role),
    pg_catalog.jsonb_build_object('role', p_role)
  );
end;
$function$;


-- ── Course access: moderators see every course, like admins ────────────────

CREATE OR REPLACE FUNCTION public.can_access_course(p_course_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and p.disabled_at is null
       and (
         p.role in ('admin', 'moderator')
         or (p.role = 'staff' and exists (
           select 1 from public.course_trainers ct where ct.trainer_id = p.id and ct.course_id = p_course_id
         ))
       )
  )
$function$;

CREATE OR REPLACE FUNCTION public.can_access_course_name(p_course_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and p.disabled_at is null
       and (
         p.role in ('admin', 'moderator')
         or (p.role = 'staff' and exists (
           select 1
             from public.course_trainers ct
             join public.courses c on c.id = ct.course_id
            where ct.trainer_id = p.id
              and lower(btrim(c.name)) = lower(btrim(p_course_name))
         ))
       )
  )
$function$;

CREATE OR REPLACE FUNCTION public.can_access_material_object(p_object_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select public.is_current_user_manager())
      or exists (
        select 1 from public.course_materials m
         where m.storage_path = p_object_name and public.can_access_course(m.course_id)
      )
$function$;


-- ── Money and certificates: moderators record payments and issue certificates ──

-- Cancelling payments, revoking certificates and changing a fee stay admin-only (unchanged).

CREATE OR REPLACE FUNCTION public.create_student_with_payment(p_student jsonb, p_initial_payment_amount bigint, p_initial_payment_date date, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student public.students%rowtype;
  v_payment jsonb := null;
  v_role text;
  v_course_name text;
  v_course_fee bigint;
  v_total bigint;
begin
  select p.role into v_role from public.profiles p where p.id = (select auth.uid()) and p.disabled_at is null;
  if (select auth.uid()) is null or v_role is null or v_role not in ('admin', 'moderator', 'staff') then
    raise exception 'Not authorized to create students' using errcode = '42501';
  end if;

  select c.name, c.fee into v_course_name, v_course_fee
    from public.courses c
   where lower(btrim(c.name)) = lower(btrim(coalesce(p_student->>'course', '')))
   order by c.id
   limit 1;
  if v_course_name is null then
    raise exception 'COURSE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_role = 'staff' and not public.can_access_course_name(v_course_name) then
    raise exception 'You are not assigned to this course' using errcode = '42501';
  end if;

  if v_role = 'staff' then
    v_total := v_course_fee;
  else
    begin
      v_total := nullif(p_student->>'total', '')::bigint;
    exception when others then
      v_total := null;
    end;
  end if;
  if v_total is null or v_total <= 0 then
    raise exception 'FEE_REQUIRED' using errcode = '22023';
  end if;

  if p_initial_payment_amount is null or p_initial_payment_amount < 0 then
    raise exception 'Invalid initial payment' using errcode = '22023';
  end if;
  if p_initial_payment_amount > 0 and v_role not in ('admin', 'moderator') then
    raise exception 'Only admins and moderators can record payments' using errcode = '42501';
  end if;

  insert into public.students (
    name, phone, course, batch, total, paid, status, gender, dob, alt_phone,
    marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
  ) values (
    p_student->>'name', p_student->>'phone', v_course_name, p_student->>'batch',
    v_total, 0, 'Pending', nullif(p_student->>'gender',''),
    nullif(p_student->>'dob','')::date, nullif(p_student->>'alt_phone',''),
    nullif(p_student->>'marital_status',''), nullif(p_student->>'email',''),
    nullif(p_student->>'country',''), nullif(p_student->>'state',''),
    nullif(p_student->>'city',''), nullif(p_student->>'area',''),
    nullif(p_student->>'lead_source',''), nullif(p_student->>'comments',''),
    coalesce(array(select jsonb_array_elements_text(coalesce(p_student->'knowledge_tags','[]'::jsonb))), array[]::text[])
  ) returning * into v_student;

  if p_initial_payment_amount > 0 then
    if p_initial_payment_amount > v_student.total then
      raise exception 'INITIAL_PAYMENT_EXCEEDS_TOTAL' using errcode = 'P0001';
    end if;
    v_payment := public.record_payment(
      v_student.register_id, p_initial_payment_amount, 'Initial Payment',
      coalesce(p_initial_payment_date, public.india_today()), null, null, null::text, p_verification_code
    );
    select * into v_student from public.students where id = v_student.id;
  end if;

  return jsonb_build_object('student', to_jsonb(v_student), 'initial_payment', v_payment);
end
$function$;

CREATE OR REPLACE FUNCTION public.record_payment(p_student_register_id integer, p_amount bigint, p_method text, p_payment_date date, p_transaction_id text, p_custom_note text, p_payment_type text, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student public.students%rowtype;
  v_payment public.payments%rowtype;
  v_rate numeric := 0;
  v_inclusive boolean;
  v_cgst bigint;
  v_sgst bigint;
  v_instance integer;
  v_type text := nullif(btrim(p_payment_type), '');
  v_date date := coalesce(p_payment_date, public.india_today());
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.role in ('admin', 'moderator') and p.disabled_at is null
  ) then raise exception 'Only admins and moderators can record payments' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amounts must be positive' using errcode = '22023';
  end if;
  if v_date > public.india_today() then
    raise exception 'PAYMENT_DATE_IN_FUTURE' using errcode = '22023';
  end if;
  if v_type is not null and length(v_type) > 100 then
    raise exception 'Payment type is too long' using errcode = '22023';
  end if;

  -- Row lock serialises concurrent payments (and cancellations) for the same student.
  select * into v_student from public.students
   where register_id = p_student_register_id for update;
  if not found then raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_amount > v_student.total - v_student.paid then
    raise exception 'PAYMENT_EXCEEDS_BALANCE' using errcode = 'P0001';
  end if;

  select case when g.enabled then g.rate else 0 end into v_rate
    from public.gst_settings g where g.id = 'default';
  v_rate := coalesce(v_rate, 0);

  select p.gst_inclusive into v_inclusive
    from public.payments p
   where p.student_id = v_student.id and p.cancelled_at is null
   order by p.created_at, p.id
   limit 1;
  if v_inclusive is null then
    select c.gst_inclusive into v_inclusive
      from public.courses c
     where lower(btrim(c.name)) = lower(btrim(v_student.course))
     order by c.id
     limit 1;
  end if;
  v_inclusive := coalesce(v_inclusive, false);
  select t.cgst, t.sgst into v_cgst, v_sgst from public.compute_payment_tax(p_amount, v_rate, v_inclusive) t;

  select count(*)::integer + 1 into v_instance
    from public.payments p where p.student_id = v_student.id and p.cancelled_at is null;
  v_type := coalesce(v_type, public.ordinal_label(v_instance) || ' Part Fees Payment');

  perform set_config('app.atomic_payment_rpc', 'on', true);
  insert into public.payments (
    student_id, student_register_id, method, amount, payment_date, transaction_id, custom_note,
    gst_rate, cgst, sgst, gst_inclusive, payment_type, instance_number
  ) values (
    v_student.id, v_student.register_id, p_method, p_amount, v_date, p_transaction_id, p_custom_note,
    v_rate, v_cgst, v_sgst, v_inclusive, v_type, v_instance
  ) returning * into v_payment;

  select * into v_student from public.students where id = v_student.id;

  insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
  values ('invoice', v_payment.id, p_verification_code, 'active');

  return jsonb_build_object('payment', to_jsonb(v_payment), 'student', to_jsonb(v_student),
    'verification_code', p_verification_code);
end
$function$;

CREATE OR REPLACE FUNCTION public.record_payment_idempotent(p_idempotency_key text, p_request_hash text, p_student_register_id integer, p_amount bigint, p_method text, p_payment_date date, p_transaction_id text, p_custom_note text, p_payment_type text, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_response jsonb;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p where p.id = v_actor and p.role in ('admin', 'moderator') and p.disabled_at is null
  ) then raise exception 'Only admins and moderators can record payments' using errcode = '42501'; end if;

  v_response := public.idempotency_begin(v_actor, p_idempotency_key, p_request_hash);
  if v_response is not null then return v_response; end if;

  v_response := public.record_payment(
    p_student_register_id, p_amount, p_method, p_payment_date, p_transaction_id,
    p_custom_note, p_payment_type, p_verification_code
  );
  perform public.idempotency_finish(v_actor, p_idempotency_key, v_response);
  return v_response;
end $function$;

CREATE OR REPLACE FUNCTION public.issue_certificate(p_student_register_id integer, p_issue_date date, p_start_date date, p_end_date date, p_skills text[], p_director_name text, p_trainer_name text, p_custom_note text, p_verification_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student public.students%rowtype;
  v_certificate public.certificates%rowtype;
  v_issue date := coalesce(p_issue_date, public.india_today());
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.role in ('admin', 'moderator') and p.disabled_at is null
  ) then raise exception 'Only admins and moderators can issue certificates' using errcode = '42501'; end if;
  if p_start_date is not null and p_end_date is not null and p_start_date > p_end_date then
    raise exception 'CERTIFICATE_DATES_INVALID' using errcode = '22023';
  end if;
  if v_issue > public.india_today() then
    raise exception 'CERTIFICATE_DATES_INVALID' using errcode = '22023';
  end if;

  select * into v_student from public.students where register_id = p_student_register_id for update;
  if not found then raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_student.total <= 0 or v_student.paid < v_student.total then
    raise exception 'FEES_OUTSTANDING' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.certificates c
     where c.student_id = v_student.id
       and lower(btrim(c.course_name)) = lower(btrim(v_student.course))
       and c.revoked_at is null
  ) then
    raise exception 'CERTIFICATE_EXISTS' using errcode = '23505';
  end if;

  insert into public.certificates (
    certificate_id, student_id, student_register_id, course_name, student_name,
    start_date, end_date, issue_date, skills, director_name, trainer_name, custom_note
  ) values (
    'TAI-' || to_char(v_issue, 'YYYY') || '-' || lpad(nextval('public.certificate_seq')::text, 4, '0'),
    v_student.id, v_student.register_id, v_student.course, v_student.name,
    p_start_date, p_end_date, v_issue, coalesce(p_skills, array[]::text[]),
    nullif(btrim(p_director_name), ''), nullif(btrim(p_trainer_name), ''), nullif(btrim(p_custom_note), '')
  ) returning * into v_certificate;

  insert into public.verifiable_documents (doc_type, reference_id, verification_code, status)
  values ('certificate', v_certificate.id::text, p_verification_code, 'active');

  return jsonb_build_object('certificate', to_jsonb(v_certificate), 'verification_code', p_verification_code);
end
$function$;


-- ── Accounts: sign-up, invites and display names know the new role ─────────────

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
  v_raw_role text;
begin
  v_raw_role := new.raw_app_meta_data->>'role';

  if v_raw_role in ('admin', 'moderator', 'staff') then
    v_role := v_raw_role;
  else
    v_role := 'pending';
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, v_role, coalesce(new.raw_user_meta_data->>'full_name', 'New User'))
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    role = case
      when public.profiles.role = 'pending' and v_raw_role in ('admin', 'moderator', 'staff') then v_raw_role
      else public.profiles.role
    end;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.redeem_invite_code(p_code text, p_user_id uuid, p_email text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_invite record;
  v_auth_email text;
  v_current_role text;
begin
  if p_code is null or btrim(p_code) = '' then
    raise exception using errcode = '22023', message = 'Invite code is required.';
  end if;

  select u.email into v_auth_email from auth.users as u where u.id = p_user_id;
  if v_auth_email is null or lower(btrim(v_auth_email)) <> lower(btrim(coalesce(p_email, ''))) then
    raise exception using errcode = '22023', message = 'Invite code cannot be applied to this account.';
  end if;

  select * into v_invite
  from public.invite_codes
  where upper(btrim(code)) = upper(btrim(p_code))
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Invalid invite code.';
  end if;
  if v_invite.is_used then
    raise exception using errcode = '22023', message = 'This invite code has already been redeemed.';
  end if;
  if v_invite.expires_at < now() then
    raise exception using errcode = '22023', message = 'This invite code has expired.';
  end if;
  if v_invite.recipient_email is not null and btrim(v_invite.recipient_email) <> ''
     and lower(btrim(v_invite.recipient_email)) <> lower(btrim(v_auth_email)) then
    raise exception using errcode = '22023', message = 'This invite code is reserved for a different email address.';
  end if;

  select role into v_current_role from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found.';
  end if;

  update public.invite_codes
  set is_used = true,
      used_by_user_id = p_user_id,
      used_at = now()
  where id = v_invite.id;

  -- Upgrade only (pending < staff < moderator < admin). Never downgrade an existing account.
  if array_position(array['pending', 'staff', 'moderator', 'admin'], v_invite.role)
     > coalesce(array_position(array['pending', 'staff', 'moderator', 'admin'], v_current_role), 0) then
    update public.profiles set role = v_invite.role where id = p_user_id;
    return v_invite.role;
  end if;

  return v_current_role;
end;
$function$;

CREATE OR REPLACE FUNCTION public.profile_display_names(p_ids uuid[])
 RETURNS TABLE(id uuid, full_name text, role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.full_name, p.role
    from public.profiles p
   where p.id = any (p_ids)
     and exists (
       select 1 from public.profiles me
        where me.id = (select auth.uid()) and me.role in ('admin', 'moderator', 'staff') and me.disabled_at is null
     )
$function$;

CREATE OR REPLACE FUNCTION public.check_profile_role_unchanged()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.role is not distinct from new.role then
    return new;
  end if;

  if coalesce((select auth.jwt() ->> 'role') = 'service_role', false) then
    return new;
  end if;

  if (select auth.uid()) is null then
    return new;
  end if;

  -- admin_change_profile_role checks who may make the change (moderators: staff and pending only).
  if pg_catalog.current_setting('app.profile_role_change', true) = 'on' then
    return new;
  end if;

  if not (select public.is_current_user_admin()) then
    raise exception 'Non-admin users cannot modify their role' using errcode = '42501';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_user_disabled(p_user_id uuid, p_disabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_was timestamptz;
  v_removed timestamptz;
  v_actor_role text;
  v_target_role text;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if p_user_id = v_actor then
    raise exception using errcode = '22023', message = 'You cannot disable your own account';
  end if;
  select role into v_actor_role from public.profiles where id = v_actor and disabled_at is null;
  if v_actor_role is null or v_actor_role not in ('admin', 'moderator') then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;

  select disabled_at, removed_at, role into v_was, v_removed, v_target_role from public.profiles where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profile not found';
  end if;
  if v_removed is not null then
    raise exception using errcode = '22023', message = 'This account was permanently removed';
  end if;
  -- Moderators manage staff accounts only (a disabled account holds role pending).
  if v_actor_role = 'moderator' and v_target_role not in ('staff', 'pending') then
    raise exception using errcode = '42501', message = 'Only admins can disable admin or moderator accounts';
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


-- ── Policies (ALTER POLICY: nothing is dropped) ──────────────────────────────
-- Payments and invoices: moderators read them (recording goes through the functions above).
alter policy payments_select_admin on public.payments
  using ((select public.is_current_user_manager()));
alter policy verifiable_documents_admin_select on public.verifiable_documents
  using ((select public.is_current_user_manager()));
alter policy verifiable_documents_admin_insert on public.verifiable_documents
  with check ((select public.is_current_user_manager()));

-- Certificates: moderators issue; update (revoke) and delete stay admin-only.
alter policy "Certificates insert policy" on public.certificates
  with check ((select public.is_current_user_manager()));

-- Courses: moderators create and edit; delete stays admin-only.
alter policy "Courses insert policy" on public.courses
  with check ((select public.is_current_user_manager()));
alter policy "Courses update policy" on public.courses
  using ((select public.is_current_user_manager()))
  with check ((select public.is_current_user_manager()));

-- Categories, skills and trainer assignments.
alter policy "Admins can manage course categories" on public.course_categories
  using ((select public.is_current_user_manager()))
  with check ((select public.is_current_user_manager()));
alter policy "Admins can manage skill tags" on public.skill_tags
  using ((select public.is_current_user_manager()))
  with check ((select public.is_current_user_manager()));
alter policy course_trainers_admin_insert on public.course_trainers
  with check ((select public.is_current_user_manager()));
alter policy course_trainers_admin_delete on public.course_trainers
  using ((select public.is_current_user_manager()));
alter policy course_trainers_read_self_or_admin on public.course_trainers
  using (trainer_id = (select auth.uid()) or (select public.is_current_user_manager()));

-- GST: moderators read the rate to record payments; changing it stays admin-only.
alter policy "GST settings select policy" on public.gst_settings
  using (exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.role in ('admin', 'moderator', 'staff') and p.disabled_at is null
  ));

-- Invite codes: moderators see, create and delete STAFF codes only. Seeing an unused admin code
-- would let them sign up as an admin.
alter policy "Admins can view invite codes" on public.invite_codes
  using ((select public.is_current_user_admin()) or (role = 'staff' and (select public.is_current_user_manager())));
alter policy "Admins can create invite codes" on public.invite_codes
  with check ((select public.is_current_user_admin()) or (role = 'staff' and (select public.is_current_user_manager())));
alter policy "Admins can delete invite codes" on public.invite_codes
  using ((select public.is_current_user_admin()) or (role = 'staff' and (select public.is_current_user_manager())));

-- Notifications: moderators also get the notices sent to admins (sign-ups to approve, payments,
-- new students).
alter policy "Users can view accessible notifications" on public.notifications
  using (exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and p.disabled_at is null
       and p.role in ('admin', 'moderator', 'staff')
       and (
         notifications.user_id = p.id
         or (notifications.user_id is null and (
           notifications.recipient_role = 'all'
           or notifications.recipient_role = p.role
           or (p.role = 'moderator' and notifications.recipient_role = 'admin')
         ))
       )
  ));

-- Profiles: moderators read every profile and edit the details of staff and pending accounts.
-- Role changes still go only through admin_change_profile_role (check_profile_role_unchanged).
alter policy profiles_admin_read on public.profiles
  using ((select public.is_current_user_manager()));
alter policy profiles_admin_update on public.profiles
  using ((select public.is_current_user_admin()) or (role in ('staff', 'pending') and (select public.is_current_user_manager())))
  with check ((select public.is_current_user_admin()) or (role in ('staff', 'pending') and (select public.is_current_user_manager())));
