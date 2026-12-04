-- Public credential pages: return what a verifier needs to check a certificate or invoice.
--
-- Students share their certificate link on resumes and LinkedIn, so the public page must show the full name
-- (it was cut to the first letter by 20261117100000_security_phase0_hardening.sql). What stays unchanged:
--   * lookup is an exact match on the random verification code; no lookup by name, invoice or certificate number;
--   * revoked, cancelled, unknown and malformed codes all return the same all-null 'Invalid' row, so the
--     function never reveals that a code once existed;
--   * the function is the only public path to these tables (security definer, empty search_path).
-- New: credential id, course dates and skills for certificates; amount paid for invoices, so a verifier can
-- tell an edited PDF from the real one; and the issuer name from brand settings.
--
-- The return type changes, so the function is dropped and recreated. Existing columns keep their names and
-- types, so the API route that reads status, document_type, student_name, course_name, issue_date and
-- invoice_number keeps working while the new app version deploys.

drop function if exists public.public_verify_document(text);

create function public.public_verify_document(p_code text)
returns table (
  status text,
  document_type text,
  student_name text,
  course_name text,
  issue_date date,
  invoice_number text,
  credential_id text,
  start_date date,
  end_date date,
  skills text[],
  amount_paise bigint,
  issuer_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := btrim(coalesce(p_code, ''));
  v_document record;
  v_issuer text;
begin
  -- Codes are URL-safe base64 (A-Z a-z 0-9 _ -). Reject anything else before touching tables.
  if v_code !~ '^[A-Za-z0-9_-]{6,128}$' then
    return query select 'Invalid'::text, null::text, null::text, null::text, null::date, null::text, null::text,
      null::date, null::date, null::text[], null::bigint, null::text;
    return;
  end if;

  select vd.doc_type, vd.reference_id
    into v_document
  from public.verifiable_documents as vd
  where vd.verification_code = v_code
    and vd.status = 'active'
    and vd.revoked_at is null;

  if not found then
    return query select 'Invalid'::text, null::text, null::text, null::text, null::date, null::text, null::text,
      null::date, null::date, null::text[], null::bigint, null::text;
    return;
  end if;

  select coalesce(nullif(btrim(b.display_name), ''), 'ThoorigAI Infotech')
    into v_issuer
  from public.brand_settings as b
  where b.id = 'default';
  v_issuer := coalesce(v_issuer, 'ThoorigAI Infotech');

  if v_document.doc_type = 'certificate' then
    return query
    select
      'Valid'::text,
      'certificate'::text,
      c.student_name,
      c.course_name,
      c.issue_date,
      null::text,
      c.certificate_id,
      c.start_date,
      c.end_date,
      coalesce(c.skills, '{}'::text[]),
      null::bigint,
      v_issuer
    from public.certificates as c
    where c.id::text = v_document.reference_id
      and c.revoked_at is null
      and c.issue_date is not null;
  elsif v_document.doc_type = 'invoice' then
    return query
    select
      'Valid'::text,
      'invoice'::text,
      s.name,
      s.course,
      p.payment_date,
      p.invoice,
      p.invoice,
      null::date,
      null::date,
      '{}'::text[],
      coalesce(p.grand_total, p.amount)::bigint,
      v_issuer
    from public.payments as p
    join public.students as s on s.id = p.student_id
    where p.id::text = v_document.reference_id
      and p.cancelled_at is null
      and p.payment_date is not null;
  end if;

  -- The document points at a revoked certificate, a cancelled payment or a missing row: same answer as unknown.
  if not found then
    return query select 'Invalid'::text, null::text, null::text, null::text, null::date, null::text, null::text,
      null::date, null::date, null::text[], null::bigint, null::text;
    return;
  end if;
end;
$$;

comment on function public.public_verify_document(text) is
  'Public credential lookup by exact verification code. Always one row: Valid with details, or Invalid with nulls.';

revoke all on function public.public_verify_document(text) from public, anon, authenticated;
grant execute on function public.public_verify_document(text) to anon, authenticated;
