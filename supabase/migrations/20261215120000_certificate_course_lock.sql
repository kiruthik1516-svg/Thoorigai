-- ══════════════════════════════════════════════════════════════════════════
-- Migration: a certificate locks the student's course and fee (2026-12-05)
--
--   1. While a student holds an active certificate, their course and fee cannot change. Moving the
--      student re-priced them to the new course (the fee follows the course) and left a valid
--      certificate naming a course they were no longer on; raising the fee left a certificate for
--      fees not paid. Revoke the certificate first, as for cancelling a payment. Renaming a course
--      is not a move and still updates every enrolled student.
--   2. Certificate issue dates start in 2020, like payment dates: a typo such as 2006 for 2026 was
--      accepted and printed on the certificate. The only certificate in production is from 2026.
--   3. The course-materials bucket accepts only what the upload form accepts (PDF, PNG and JPEG).
--      Production had drifted to also allow ZIP, Word, PowerPoint, plain text and any binary file
--      (application/octet-stream), which a signed-in trainer could upload straight to Storage.
--      Files already stored are kept.
--   4. is_current_user_admin() also requires the account to be enabled, like
--      is_current_user_manager(). Disabling already drops the role to pending, so this only
--      guards against a profile edited by hand.
-- ══════════════════════════════════════════════════════════════════════════

create or replace function public.tg__students__certificate_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(current_setting('app.course_rename', true), '') = 'on' then
    return new;
  end if;
  if (lower(btrim(coalesce(new.course, ''))) is distinct from lower(btrim(coalesce(old.course, ''))))
     or (new.total is distinct from old.total) then
    if exists (
      select 1 from public.certificates c where c.student_id = old.id and c.revoked_at is null
    ) then
      raise exception 'CERTIFICATE_ISSUED: revoke the student''s certificate before changing their course or fee'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$function$;

revoke all on function public.tg__students__certificate_lock() from public, anon, authenticated;

-- Runs before _150_guard_changes, which re-prices a student who changes course.
drop trigger if exists _140_certificate_lock on public.students;
create trigger _140_certificate_lock
  before update of course, total on public.students
  for each row execute function public.tg__students__certificate_lock();

alter table public.certificates
  add constraint certificates_issue_date_from_2020 check (issue_date >= date '2020-01-01');

update storage.buckets
   set allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg']
 where id = 'course-materials';

create or replace function public.is_current_user_admin()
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
      where id = (select auth.uid()) and role = 'admin' and disabled_at is null
    );
$function$;
