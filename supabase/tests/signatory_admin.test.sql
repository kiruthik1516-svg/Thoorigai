-- Tests for 20261229120000_signatory_admin: who may add, change and remove the signatures kept by name.
begin;
select plan(40);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000009a1', 'sa-admin@example.test', '{"role":"admin"}', '{"full_name":"SA Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009a2', 'sa-mod@example.test', '{"role":"moderator"}', '{"full_name":"SA Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009a3', 'sa-staff@example.test', '{"role":"staff"}', '{"full_name":"SA Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009a4', 'sa-admin2@example.test', '{"role":"admin"}', '{"full_name":"SA Admin Two"}', 'authenticated', 'authenticated');

-- Admin Two has an authenticator app: a session that has not entered its code (aal1) is refused.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
values ('00000000-0000-4000-8000-0000000009f1', '00000000-0000-4000-8000-0000000009a4', 'totp', 'verified', now(), now(), 'test');

-- Two rows loaded the old way (with the server key), to be told apart from the ones made below.
insert into public.signatories (id, name, document, image, position)
values
  ('old-invoice', 'Old Invoice', 'invoice', 'data:image/png;base64,iVBORw0KGgo=', 4),
  ('old-certificate', 'Old Certificate', 'certificate', 'data:image/png;base64,iVBORw0KGgo=', 7);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a1","role":"authenticated","aal":"aal2"}', true);

-- A new person on invoices only.
select lives_ok(
  $$ select public.save_signatory('  Ada   Lovelace ', true, false, 'data:image/png;base64,iVBORw0KGgoAAAA=') $$,
  'an admin adds a person'
);
select is(
  (select id from public.signatories where document = 'invoice' and name = 'Ada Lovelace'),
  'ada-lovelace-invoice',
  'the row is named for the person and the document, with the spaces tidied'
);
select is(
  (select position::int from public.signatories where id = 'ada-lovelace-invoice'), 5,
  'a new person goes last in the document''s order'
);
select is(
  (select count(*)::int from public.signatories where name = 'Ada Lovelace'), 1,
  'only the chosen document got a row'
);

-- The same person, found by name whatever the case or spacing: switch certificates on without a new picture.
select lives_ok(
  $$ select public.save_signatory('ADA lovelace', true, true, null) $$,
  'an admin turns a second document on without choosing the picture again'
);
select ok(
  (select count(*) = 2 and count(distinct image) = 1 and bool_and(name = 'Ada Lovelace')
   from public.signatories where lower(name) = 'ada lovelace'),
  'the new row copies the picture, and the person''s name is kept as first written'
);
select is(
  (select position::int from public.signatories where id = 'ada-lovelace-certificate'), 8,
  'the certificate row goes last among certificates'
);

-- A new picture replaces it on every document the person has.
select lives_ok(
  $$ select public.save_signatory('Ada Lovelace', true, true, 'data:image/png;base64,iVBORw0KGgoBBBB=') $$,
  'an admin replaces the picture'
);
select is(
  (select count(*)::int from public.signatories
   where lower(name) = 'ada lovelace' and image = 'data:image/png;base64,iVBORw0KGgoBBBB='),
  2,
  'the new picture is on both documents'
);

-- Turning a document off removes its row.
select lives_ok(
  $$ select public.save_signatory('Ada Lovelace', false, true, null) $$,
  'an admin turns a document off'
);
select is(
  (select string_agg(document, ',') from public.signatories where lower(name) = 'ada lovelace'), 'certificate',
  'only the document left on has a row'
);

-- What is refused.
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', false, false, null) $$,
  '22023', null, 'at least one document must stay on (removing is a separate step)'
);
select throws_ok(
  $$ select public.save_signatory('Brand New', true, false, null) $$,
  '22023', null, 'a new person needs a picture'
);
select throws_ok(
  $$ select public.save_signatory('   ', true, false, 'data:image/png;base64,iVBORw0KGgo=') $$,
  '22023', null, 'a name is needed'
);
select throws_ok(
  $$ select public.save_signatory(repeat('x', 101), true, false, 'data:image/png;base64,iVBORw0KGgo=') $$,
  '22023', null, 'a name over 100 characters is refused'
);
select throws_ok(
  $$ select public.save_signatory('Bad' || chr(1) || 'Name', true, false, 'data:image/png;base64,iVBORw0KGgo=') $$,
  '22023', null, 'a name with a control character is refused'
);
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', true, false, 'https://example.test/x.png') $$,
  '22023', null, 'only an embedded PNG is accepted'
);
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', null, true, 'data:image/png;base64,iVBORw0KGgo=') $$,
  '22023', null, 'the document switches must be given'
);
select is(
  (select count(*)::int from public.signatories where lower(name) = 'ada lovelace'), 1,
  'a refused save changed nothing'
);

-- Names with no Latin letters still get a usable, unique id.
select lives_ok(
  $$ select public.save_signatory('கிருத்திகா', true, false, 'data:image/png;base64,iVBORw0KGgo=') $$,
  'a name in another script is accepted'
);
select lives_ok(
  $$ select public.save_signatory('செல்வி', true, false, 'data:image/png;base64,iVBORw0KGgo=') $$,
  'and a second one'
);
select is(
  (select string_agg(id, ',' order by id) from public.signatories where id like 'person-invoice%'),
  'person-invoice,person-invoice-2',
  'their ids do not collide'
);

-- Everyone else, and a session that has not entered its code, is refused.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a2","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', true, true, null) $$,
  '42501', null, 'a moderator cannot change signatures by name'
);
select throws_ok($$ select public.remove_signatory('Ada Lovelace') $$, '42501', null, 'a moderator cannot remove them');
select is(
  (select count(*)::int from public.signatories where name = 'Ada Lovelace'), 1,
  'a moderator can still read them (they print the documents)'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a3","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', true, true, null) $$,
  '42501', null, 'staff cannot change signatures by name'
);
select throws_ok($$ select public.remove_signatory('Ada Lovelace') $$, '42501', null, 'staff cannot remove them');
select is((select count(*)::int from public.signatories), 0, 'staff cannot read them');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a4","role":"authenticated","aal":"aal1"}', true);
select throws_ok(
  $$ select public.save_signatory('Ada Lovelace', true, true, null) $$,
  '42501', null, 'an admin who has not entered their code cannot save'
);
select throws_ok(
  $$ select public.remove_signatory('Ada Lovelace') $$,
  '42501', null, 'nor remove'
);

-- Nobody writes the table directly.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a1","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ insert into public.signatories (id, name, document, image)
     values ('direct', 'Direct', 'invoice', 'data:image/png;base64,iVBORw0KGgo=') $$,
  '42501', null, 'not even an admin can insert a row directly'
);
select throws_ok($$ delete from public.signatories $$, '42501', null, 'or delete one directly');

-- Removing.
select lives_ok($$ select public.remove_signatory(' ada  LOVELACE ') $$, 'an admin removes a person, whatever the case');
select is(
  (select count(*)::int from public.signatories where lower(name) = 'ada lovelace'), 0,
  'every document of theirs is gone'
);
select is(
  (select count(*)::int from public.signatories where id in ('old-invoice', 'old-certificate')), 2,
  'nobody else was touched'
);
select throws_ok($$ select public.remove_signatory('Ada Lovelace') $$, 'P0002', null, 'removing someone who is not there is refused');
select throws_ok($$ select public.remove_signatory('') $$, 'P0002', null, 'an empty name removes nothing');

-- Every change is in the audit log, and the image never is.
reset role;
select ok(
  (select count(*) = 7 from public.audit_log where table_name = 'signatories'),
  'each of the seven changes made above is audited, once'
);
select ok(
  (select count(*) = 0 from public.audit_log
   where table_name = 'signatories' and (new_values::text like '%data:image%' or old_values::text like '%data:image%'
         or new_values ? 'image' or old_values ? 'image')),
  'the audit log never holds the image'
);
select ok(
  not has_function_privilege('anon', 'public.save_signatory(text, boolean, boolean, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.remove_signatory(text)', 'EXECUTE'),
  'a visitor who is not signed in can run neither function'
);

select * from finish();
rollback;
