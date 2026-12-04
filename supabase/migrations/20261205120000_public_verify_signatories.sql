-- Public credential page: return the certificate's signatories, so the page can show the certificate exactly as
-- it was printed (director and trainer names appear on the printed copy).
--
-- Only two columns are added (director_name, trainer_name, null for invoices and for Invalid rows). Everything
-- else is as in 20261204120000_public_verify_full_credential.sql: exact match on the random code, one row always,
-- revoked/cancelled/unknown/malformed all return the same all-null Invalid row, security definer, empty search_path.
-- The return type changes, so the function is dropped and recreated; existing columns keep their names and order,
-- so the app version still running during deployment keeps working.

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
  issuer_name text,
  director_name text,
  trainer_name text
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
      null::date, null::date, null::text[], null::bigint, null::text, null::text, null::text;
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
      null::date, null::date, null::text[], null::bigint, null::text, null::text, null::text;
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
      v_issuer,
      nullif(btrim(c.director_name), ''),
      nullif(btrim(c.trainer_name), '')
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
      v_issuer,
      null::text,
      null::text
    from public.payments as p
    join public.students as s on s.id = p.student_id
    where p.id::text = v_document.reference_id
      and p.cancelled_at is null
      and p.payment_date is not null;
  end if;

  -- The document points at a revoked certificate, a cancelled payment or a missing row: same answer as unknown.
  if not found then
    return query select 'Invalid'::text, null::text, null::text, null::text, null::date, null::text, null::text,
      null::date, null::date, null::text[], null::bigint, null::text, null::text, null::text;
    return;
  end if;
end;
$$;

comment on function public.public_verify_document(text) is
  'Public credential lookup by exact verification code. Always one row: Valid with details, or Invalid with nulls.';

revoke all on function public.public_verify_document(text) from public, anon, authenticated;
grant execute on function public.public_verify_document(text) to anon, authenticated;
