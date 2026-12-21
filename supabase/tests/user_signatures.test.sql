-- Tests for 20261228120000_user_signatures: who may save, read, approve and remove a signature.
begin;
select plan(31);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000008a1', 'us-admin@example.test', '{"role":"admin"}', '{"full_name":"US Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008a2', 'us-mod@example.test', '{"role":"moderator"}', '{"full_name":"US Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008a3', 'us-staff@example.test', '{"role":"staff"}', '{"full_name":"US Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008a4', 'us-staff2@example.test', '{"role":"staff"}', '{"full_name":"US Staff Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000008a5', 'us-wait@example.test', '{"role":"pending"}', '{"full_name":"US Pending"}', 'authenticated', 'authenticated');

-- Staff Two has an authenticator app: a session that has not entered its code (aal1) is refused.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
values ('00000000-0000-4000-8000-0000000008f1', '00000000-0000-4000-8000-0000000008a4', 'totp', 'verified', now(), now(), 'test');

set local role authenticated;

-- Staff Staff saves one: it waits for an admin, and is meant for the log sheet only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a3","role":"authenticated","aal":"aal2"}', true);
select is(
  (select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 120, 60)),
  'pending',
  'a staff member''s signature waits for an admin'
);
select ok(
  (select for_log_sheet and not for_invoice and not for_certificate and status = 'pending' and approved_by is null
   from public.user_signatures where profile_id = '00000000-0000-4000-8000-0000000008a3'),
  'a new non-admin signature is for the log sheet only until an admin decides'
);
select is(
  (select count(*)::int from public.user_signatures), 1, 'a person reads their own signature, and only that'
);

-- A moderator does not see one that is still waiting.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a2","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.user_signatures), 0, 'a moderator cannot read a signature that is waiting');

-- Another staff member sees nothing.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a4","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.user_signatures), 0, 'another staff member cannot read it either');

-- An admin saves theirs: live at once, for every document.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated","aal":"aal2"}', true);
select is(
  (select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 200, 80)),
  'approved',
  'an admin''s own signature is approved at once'
);
select ok(
  (select for_invoice and for_certificate and for_log_sheet and approved_by = profile_id and approved_at is not null
   from public.user_signatures where profile_id = '00000000-0000-4000-8000-0000000008a1'),
  'an admin''s signature is for all three documents'
);
select is((select count(*)::int from public.user_signatures), 2, 'an admin reads every signature, waiting ones included');

-- A moderator reads the approved one only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a2","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.user_signatures), 1, 'a moderator reads the approved signature only');

-- Only an admin approves.
select throws_ok(
  $$ select public.approve_signature('00000000-0000-4000-8000-0000000008a3', true, true, true) $$,
  '42501', null, 'a moderator cannot approve a signature'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a3","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.approve_signature('00000000-0000-4000-8000-0000000008a3', true, true, true) $$,
  '42501', null, 'a person cannot approve their own signature'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$ select public.approve_signature('00000000-0000-4000-8000-0000000008a3', true, false, true) $$,
  'an admin approves a signature and chooses where it is used'
);
select ok(
  (select status = 'approved' and for_invoice and not for_certificate and for_log_sheet
     and approved_by = '00000000-0000-4000-8000-0000000008a1' and approved_at is not null
   from public.user_signatures where profile_id = '00000000-0000-4000-8000-0000000008a3'),
  'the approval records who approved it and the chosen documents'
);
select throws_ok(
  $$ select public.approve_signature('00000000-0000-4000-8000-0000000008a4', true, true, true) $$,
  'P0002', null, 'approving a signature that does not exist is refused'
);

-- Replacing an approved signature sends a non-admin's back to waiting, with the documents kept.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a3","role":"authenticated","aal":"aal2"}', true);
select is(
  (select public.save_my_signature('data:image/png;base64,iVBORw0KGgoAAAA=', 130, 64)),
  'pending',
  'replacing an approved signature sends it back to waiting'
);
select ok(
  (select status = 'pending' and approved_by is null and approved_at is null and for_invoice and not for_certificate
   from public.user_signatures where profile_id = '00000000-0000-4000-8000-0000000008a3'),
  'the new image is not approved, and the admin''s choice of documents is kept'
);

-- Nobody writes the table directly.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ insert into public.user_signatures (profile_id, image, width, height)
     values ('00000000-0000-4000-8000-0000000008a2', 'data:image/png;base64,iVBORw0KGgo=', 10, 10) $$,
  '42501', null, 'not even an admin can insert a signature directly'
);
select throws_ok(
  $$ update public.user_signatures set status = 'approved' $$,
  '42501', null, 'not even an admin can change one directly'
);
select throws_ok($$ delete from public.user_signatures $$, '42501', null, 'not even an admin can delete one directly');

-- What is accepted.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a2","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.save_my_signature('https://example.test/x.png', 10, 10) $$,
  '22023', null, 'only an embedded PNG is accepted'
);
select throws_ok(
  $$ select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 0, 10) $$,
  '22023', null, 'the image size must be sensible'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a5","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 10, 10) $$,
  '42501', null, 'an account that is not yet approved cannot save a signature'
);

-- A signed-in code is needed when the account has one.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a4","role":"authenticated","aal":"aal1"}', true);
select throws_ok(
  $$ select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 10, 10) $$,
  '42501', null, 'a session that has not entered its code cannot save a signature'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a4","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$ select public.save_my_signature('data:image/png;base64,iVBORw0KGgo=', 10, 10) $$,
  'with the code entered it is saved'
);

-- Removing.
select throws_ok(
  $$ select public.remove_signature('00000000-0000-4000-8000-0000000008a3') $$,
  '42501', null, 'a person cannot remove someone else''s signature'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a3","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$ select public.remove_signature('00000000-0000-4000-8000-0000000008a3') $$,
  'a person removes their own signature'
);
select throws_ok(
  $$ select public.remove_signature('00000000-0000-4000-8000-0000000008a3') $$,
  'P0002', null, 'removing one that is not there is refused'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000008a1","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$ select public.remove_signature('00000000-0000-4000-8000-0000000008a4') $$,
  'an admin removes anyone''s signature'
);

-- Every change is in the audit log, and the image never is.
reset role;
select ok(
  (select count(*) >= 7 from public.audit_log where table_name = 'user_signatures'),
  'saving, approving and removing are all audited'
);
select ok(
  (select count(*) = 0 from public.audit_log
   where table_name = 'user_signatures' and (new_values ? 'image' or old_values ? 'image')),
  'the audit log never holds the image'
);
select ok(
  not has_function_privilege('anon', 'public.save_my_signature(text, integer, integer)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.approve_signature(uuid, boolean, boolean, boolean)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.remove_signature(uuid)', 'EXECUTE'),
  'a visitor who is not signed in can run none of the functions'
);

select * from finish();
rollback;
