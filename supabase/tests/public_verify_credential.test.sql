begin;
select plan(11);

insert into public.students (id, name, phone, course, batch, total, paid)
values ('00000000-0000-4000-8000-00000000c001', 'Verify Student', '9000000001', 'Full Stack Development', 'B1', 0, 0);

insert into public.certificates (id, certificate_id, student_id, student_name, student_register_id, course_name,
                                 issue_date, start_date, end_date, skills, director_name, trainer_name)
select '00000000-0000-4000-8000-00000000c101', 'TAI-TEST-0001', s.id, s.name, s.register_id, 'Full Stack Development',
       date '2026-11-30', date '2026-08-01', date '2026-11-15', array['React', 'SQL'], 'Dr. Test Director', '  '
from public.students as s where s.id = '00000000-0000-4000-8000-00000000c001';

insert into public.certificates (id, certificate_id, student_id, student_name, student_register_id, course_name,
                                 issue_date, revoked_at)
select '00000000-0000-4000-8000-00000000c102', 'TAI-TEST-0002', s.id, s.name, s.register_id, 'Full Stack Development',
       date '2026-11-30', now()
from public.students as s where s.id = '00000000-0000-4000-8000-00000000c001';

insert into public.verifiable_documents (doc_type, reference_id, verification_code, status) values
  ('certificate', '00000000-0000-4000-8000-00000000c101', 'credential-valid-cert', 'active'),
  ('certificate', '00000000-0000-4000-8000-00000000c102', 'credential-revoked-cert', 'active'),
  ('certificate', gen_random_uuid()::text, 'credential-missing-cert', 'active');

select is(
  (select to_jsonb(r) - 'issuer_name' from public.public_verify_document('credential-valid-cert') as r),
  jsonb_build_object(
    'status', 'Valid', 'document_type', 'certificate', 'student_name', 'Verify Student',
    'course_name', 'Full Stack Development', 'issue_date', '2026-11-30', 'invoice_number', null,
    'credential_id', 'TAI-TEST-0001', 'start_date', '2026-08-01', 'end_date', '2026-11-15',
    'skills', jsonb_build_array('React', 'SQL'), 'amount_paise', null,
    'director_name', 'Dr. Test Director', 'trainer_name', null),
  'a valid certificate shows the full name, credential id, dates, skills and signatories (blank names are null)'
);

select isnt(
  (select issuer_name from public.public_verify_document('credential-valid-cert')),
  null,
  'a valid credential names its issuer'
);

select is(
  (select count(*)::integer from public.public_verify_document('credential-valid-cert')),
  1,
  'a valid code returns exactly one row'
);

select is(
  (select to_jsonb(r) from public.public_verify_document('credential-revoked-cert') as r),
  (select to_jsonb(r) from public.public_verify_document('credential-unknown-code') as r),
  'a certificate revoked on its own row looks exactly like an unknown code'
);

select is(
  (select to_jsonb(r) from public.public_verify_document('credential-missing-cert') as r),
  (select to_jsonb(r) from public.public_verify_document('credential-unknown-code') as r),
  'a code whose certificate is gone looks exactly like an unknown code'
);

select is(
  (select status from public.public_verify_document('credential-unknown-code')),
  'Invalid',
  'an unknown code is Invalid'
);

select is(
  (select count(*)::integer from public.public_verify_document('bad code!')),
  1,
  'a malformed code still returns exactly one row'
);

select is(
  (select student_name from public.public_verify_document('credential-unknown-code')),
  null,
  'an Invalid result carries no personal data'
);

select is(
  (select director_name from public.public_verify_document('credential-unknown-code')),
  null,
  'an Invalid result carries no signatory names'
);

select is(
  (select proargnames from pg_catalog.pg_proc
   where oid = 'public.public_verify_document(text)'::regprocedure),
  array['p_code', 'status', 'document_type', 'student_name', 'course_name', 'issue_date', 'invoice_number',
        'credential_id', 'start_date', 'end_date', 'skills', 'amount_paise', 'issuer_name',
        'director_name', 'trainer_name']::text[],
  'existing columns keep their order, so the app version still deployed keeps reading them'
);

select is(
  (select count(*)::integer from information_schema.routine_privileges
   where routine_schema = 'public' and routine_name = 'public_verify_document'
     and grantee in ('anon', 'authenticated') and privilege_type = 'EXECUTE'),
  2,
  'anon and authenticated can still execute the recreated function'
);

select * from finish();
rollback;
