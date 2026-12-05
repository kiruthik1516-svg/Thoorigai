-- ══════════════════════════════════════════════════════════════════════════
-- Migration: staff cannot read fees through the database API (2026-12-05)
--
--   Staff never see fees in the app, but the app only blanked them on the server: signed-in users
--   could still read students.total, paid and status straight from the Data API with their own
--   session, and since staff see every course (20261209120000) that meant every student's fee.
--   get_dashboard_summary(_for_period) ran with the caller's rights and returned the outstanding
--   total to staff the same way.
--
--   Now:
--   - signed-in users may read every students column except total, paid and status;
--   - admins and moderators read whole student rows through manager_students(), which returns
--     nothing for anyone else;
--   - the dashboard summaries run as definer: students are limited to the caller's courses, and
--     money figures are 0 unless the caller is an admin or moderator.
--   Writes are unchanged (only admins change a fee; paid and status follow the payments ledger).
-- ══════════════════════════════════════════════════════════════════════════

revoke select on public.students from authenticated;
grant select (
  id, register_id, name, course, batch, phone, created_at, updated_at, gender, dob, alt_phone,
  marital_status, email, country, state, city, area, lead_source, comments, knowledge_tags
) on public.students to authenticated;

create or replace function public.manager_students()
returns setof public.students
language sql
stable
security definer
set search_path = ''
as $function$
  select s.* from public.students s where (select public.is_current_user_manager())
$function$;

comment on function public.manager_students() is
  'Whole student rows, fees included, for admins and moderators; empty for everyone else. Filter, sort and page it like the table.';
revoke all on function public.manager_students() from public, anon;
grant execute on function public.manager_students() to authenticated, service_role;

create or replace function public.get_dashboard_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with viewer as (select (select public.is_current_user_manager()) as manager),
  visible as (
    select s.course, s.total, s.paid from public.students s
     where (select public.can_access_course_name(s.course))
  )
  select pg_catalog.jsonb_build_object(
    'studentCount', (select count(*) from visible),
    'revenuePaise', case when (select manager from viewer) then
      (select coalesce(sum(amount), 0) from public.payments where cancelled_at is null) else 0 end,
    'gstCollectedPaise', case when (select manager from viewer) then
      (select coalesce(sum(cgst + sgst), 0) from public.payments where cancelled_at is null) else 0 end,
    'outstandingPaise', case when (select manager from viewer) then
      (select coalesce(sum(total - paid), 0) from visible) else 0 end,
    'eligibleCount', case when (select manager from viewer) then
      (select count(*) from visible where total > 0 and paid >= total) else 0 end,
    'monthlyRevenuePaise', case when (select manager from viewer) then (
      select coalesce(sum(amount), 0) from public.payments
       where cancelled_at is null
         and payment_date >= date_trunc('month', public.india_today())::date
    ) else 0 end,
    'courseMix', (
      select coalesce(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('course', course, 'studentCount', student_count)
        order by student_count desc, course
      ), '[]'::jsonb)
      from (select course, count(*) as student_count from visible group by course) as course_totals
    )
  );
$function$;

create or replace function public.get_dashboard_summary_for_period(p_start_date date, p_end_date date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with viewer as (select (select public.is_current_user_manager()) as manager),
  enrolled as (
    select s.course, s.total, s.paid from public.students s
     where (s.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
       and (select public.can_access_course_name(s.course))
  ),
  period_payments as (
    select p.amount, p.cgst, p.sgst from public.payments p
     where p.cancelled_at is null and p.payment_date between p_start_date and p_end_date
       and (select manager from viewer)
  )
  select pg_catalog.jsonb_build_object(
    'studentCount', (select count(*) from enrolled),
    'revenuePaise', (select coalesce(sum(amount), 0) from period_payments),
    'gstCollectedPaise', (select coalesce(sum(cgst + sgst), 0) from period_payments),
    'outstandingPaise', case when (select manager from viewer) then
      (select coalesce(sum(total - paid), 0) from enrolled) else 0 end,
    'eligibleCount', case when (select manager from viewer) then
      (select count(*) from enrolled where total > 0 and paid >= total) else 0 end,
    'monthlyRevenuePaise', (select coalesce(sum(amount), 0) from period_payments),
    'courseMix', (
      select coalesce(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('course', course, 'studentCount', student_count)
        order by student_count desc, course
      ), '[]'::jsonb)
      from (select course, count(*) as student_count from enrolled group by course) as course_totals
    )
  );
$function$;

revoke all on function public.get_dashboard_summary() from public, anon;
grant execute on function public.get_dashboard_summary() to authenticated, service_role;
revoke all on function public.get_dashboard_summary_for_period(date, date) from public, anon;
grant execute on function public.get_dashboard_summary_for_period(date, date) to authenticated, service_role;
